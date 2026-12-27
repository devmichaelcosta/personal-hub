using System.Collections.Concurrent;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Text;

namespace PersonalHub.Web.Services.ComprasFuturas;

public sealed class LeitorPrecoPagina : ILeitorPrecoPagina, IDisposable
{
    private const int LimiteBytesDescompactados = 2_000_000;
    private const int LimiteRedirecionamentos = 5;
    private static readonly ConcurrentDictionary<string, LimiterHost> Limitadores = new(StringComparer.OrdinalIgnoreCase);
    private readonly HttpClient _httpClient;
    private readonly ExtratorPrecoHtml _extrator;

    public LeitorPrecoPagina(ExtratorPrecoHtml extrator)
    {
        _extrator = extrator;
        _httpClient = new HttpClient(CriarHandler()) { Timeout = TimeSpan.FromSeconds(15) };
        _httpClient.DefaultRequestHeaders.UserAgent.ParseAdd("PersonalHubPriceMonitor/1.0 (+local price tracking)");
        _httpClient.DefaultRequestHeaders.Accept.ParseAdd("text/html,application/xhtml+xml,application/ld+json;q=0.9,*/*;q=0.5");
        _httpClient.DefaultRequestHeaders.AcceptEncoding.ParseAdd("gzip, deflate, br");
    }

    internal static SocketsHttpHandler CriarHandler() =>
        new()
        {
            AllowAutoRedirect = false,
            ConnectTimeout = TimeSpan.FromSeconds(8),
            PooledConnectionLifetime = TimeSpan.FromMinutes(3),
            ConnectCallback = ConectarEmEnderecoPublicoAsync
        };

    public async Task<ResultadoLeituraPreco> LerAsync(string url, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out Uri? uri))
            return Falha("O endereço da oferta é inválido.");

        for (int tentativa = 0; tentativa <= LimiteRedirecionamentos; tentativa++)
        {
            if (!await UrlPublicaAsync(uri, cancellationToken))
                return Falha("O endereço aponta para um host ou endereço de rede não público.");

            try
            {
                await AguardarIntervaloHostAsync(uri.DnsSafeHost, cancellationToken);
                using HttpRequestMessage request = new(HttpMethod.Get, uri);
                using HttpResponseMessage response = await _httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);

                if ((int)response.StatusCode is >= 300 and < 400)
                {
                    if (tentativa == LimiteRedirecionamentos || response.Headers.Location is null)
                        return Falha("A página excedeu o limite de redirecionamentos.");
                    uri = response.Headers.Location.IsAbsoluteUri
                        ? response.Headers.Location
                        : new Uri(uri, response.Headers.Location);
                    continue;
                }

                return await LerRespostaAsync(response, _extrator, cancellationToken);
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                return Falha("A loja demorou demais para responder.");
            }
            catch (HttpRequestException)
            {
                return Falha("Não foi possível acessar a página da loja.");
            }
            catch (SocketException)
            {
                return Falha("O host da loja não pôde ser acessado com segurança.");
            }
            catch (UriFormatException)
            {
                return Falha("A página retornou um redirecionamento inválido.");
            }
            catch (InvalidDataException)
            {
                return Falha("A loja retornou conteúdo comprimido inválido ou não suportado.");
            }
        }

        return Falha("Não foi possível verificar a oferta.");
    }

    internal static async Task<ResultadoLeituraPreco> LerRespostaAsync(
        HttpResponseMessage response,
        ExtratorPrecoHtml extrator,
        CancellationToken cancellationToken)
    {
        if (!response.IsSuccessStatusCode)
            return Falha($"A loja respondeu com HTTP {(int)response.StatusCode}.");

        await using Stream streamOriginal = await response.Content.ReadAsStreamAsync(cancellationToken);
        await using Stream stream = DescompactarConteudo(streamOriginal, response.Content.Headers.ContentEncoding);
        using MemoryStream conteudo = new();
        byte[] buffer = new byte[8192];
        int total = 0;
        int lidos;
        while ((lidos = await stream.ReadAsync(
            buffer.AsMemory(0, Math.Min(buffer.Length, LimiteBytesDescompactados - total + 1)),
            cancellationToken)) > 0)
        {
            total += lidos;
            if (total > LimiteBytesDescompactados)
                return Falha("A página excede o limite de tamanho permitido.");
            await conteudo.WriteAsync(buffer.AsMemory(0, lidos), cancellationToken);
        }

        return extrator.Extrair(Encoding.UTF8.GetString(conteudo.ToArray()));
    }

    private static Stream DescompactarConteudo(Stream stream, IEnumerable<string> codificacoes)
    {
        Stream resultado = stream;
        foreach (string codificacao in codificacoes.Reverse())
        {
            resultado = codificacao.ToLowerInvariant() switch
            {
                "gzip" => new GZipStream(resultado, CompressionMode.Decompress),
                "deflate" => new ZLibStream(resultado, CompressionMode.Decompress),
                "br" => new BrotliStream(resultado, CompressionMode.Decompress),
                "identity" => resultado,
                _ => throw new InvalidDataException($"Codificação de conteúdo não suportada: {codificacao}.")
            };
        }

        return resultado;
    }

    private static async Task AguardarIntervaloHostAsync(string host, CancellationToken cancellationToken)
    {
        LimiterHost limiter = Limitadores.GetOrAdd(host, _ => new LimiterHost());
        await limiter.Semaforo.WaitAsync(cancellationToken);
        try
        {
            TimeSpan restante = limiter.UltimaRequisicaoUtc.AddSeconds(2) - DateTime.UtcNow;
            if (limiter.UltimaRequisicaoUtc != default && restante > TimeSpan.Zero)
                await Task.Delay(restante, cancellationToken);
            limiter.UltimaRequisicaoUtc = DateTime.UtcNow;
        }
        finally
        {
            limiter.Semaforo.Release();
        }
    }

    private static async ValueTask<Stream> ConectarEmEnderecoPublicoAsync(
        SocketsHttpConnectionContext contexto,
        CancellationToken cancellationToken)
    {
        IPAddress[] enderecos = await Dns.GetHostAddressesAsync(contexto.DnsEndPoint.Host, cancellationToken);
        foreach (IPAddress endereco in enderecos)
        {
            if (!EnderecoPublico(endereco))
                throw new SocketException((int)SocketError.AccessDenied);

            Socket socket = new(endereco.AddressFamily, SocketType.Stream, ProtocolType.Tcp);
            try
            {
                await socket.ConnectAsync(new IPEndPoint(endereco, contexto.DnsEndPoint.Port), cancellationToken);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        }

        throw new SocketException((int)SocketError.HostNotFound);
    }

    private static async Task<bool> UrlPublicaAsync(Uri uri, CancellationToken cancellationToken)
    {
        if ((!uri.Scheme.Equals(Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase) &&
             !uri.Scheme.Equals(Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            (uri.Port != 80 && uri.Port != 443))
            return false;

        try
        {
            IPAddress[] enderecos = IPAddress.TryParse(uri.Host, out IPAddress? literal)
                ? [literal]
                : await Dns.GetHostAddressesAsync(uri.DnsSafeHost, cancellationToken);
            return enderecos.Length > 0 && enderecos.All(EnderecoPublico);
        }
        catch (SocketException)
        {
            return false;
        }
    }

    private static bool EnderecoPublico(IPAddress endereco)
    {
        if (endereco.IsIPv4MappedToIPv6)
            endereco = endereco.MapToIPv4();

        byte[] bytes = endereco.GetAddressBytes();
        if (IPAddress.IsLoopback(endereco))
            return false;

        if (endereco.AddressFamily == AddressFamily.InterNetwork)
        {
            return !(bytes[0] == 0 || bytes[0] == 10 || bytes[0] == 127 ||
                (bytes[0] == 100 && bytes[1] is >= 64 and <= 127) ||
                (bytes[0] == 169 && bytes[1] == 254) ||
                (bytes[0] == 172 && bytes[1] is >= 16 and <= 31) ||
                (bytes[0] == 192 && bytes[1] == 168) ||
                (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 0) ||
                (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 2) ||
                (bytes[0] == 198 && bytes[1] is 18 or 19) ||
                (bytes[0] == 198 && bytes[1] == 51 && bytes[2] == 100) ||
                (bytes[0] == 203 && bytes[1] == 0 && bytes[2] == 113) ||
                bytes[0] >= 224);
        }

        if (endereco.AddressFamily == AddressFamily.InterNetworkV6)
            return !(endereco.IsIPv6LinkLocal || endereco.IsIPv6SiteLocal ||
                endereco.IsIPv6Multicast || (bytes[0] & 0xfe) == 0xfc);

        return false;
    }

    private static ResultadoLeituraPreco Falha(string mensagem) => new(false, null, null, null, mensagem);

    public void Dispose() => _httpClient.Dispose();

    private sealed class LimiterHost
    {
        public SemaphoreSlim Semaforo { get; } = new(1, 1);
        public DateTime UltimaRequisicaoUtc { get; set; }
    }
}
