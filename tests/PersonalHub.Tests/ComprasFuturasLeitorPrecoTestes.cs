using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using PersonalHub.Web.Services.ComprasFuturas;
using Xunit;

namespace PersonalHub.Tests;

public sealed class ComprasFuturasLeitorPrecoTestes
{
    private readonly ExtratorPrecoHtml _extrator = new();

    [Theory]
    [InlineData("gzip")]
    [InlineData("deflate")]
    [InlineData("br")]
    public async Task Leitor_DeveDescompactarRespostaHttpEExtrairPreco(string codificacao)
    {
        const string html = "<html><script type=\"application/ld+json\">{\"@type\":\"Product\",\"offers\":{\"@type\":\"Offer\",\"price\":149.9}}</script></html>";
        using MemoryStream comprimido = new();
        using (Stream compressor = codificacao switch
        {
            "gzip" => new GZipStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            "deflate" => new ZLibStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            "br" => new BrotliStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            _ => throw new System.ArgumentOutOfRangeException(nameof(codificacao))
        })
        {
            compressor.Write(Encoding.UTF8.GetBytes(html));
        }

        using HttpResponseMessage response = new(HttpStatusCode.OK)
        {
            Content = new ByteArrayContent(comprimido.ToArray())
        };
        response.Content.Headers.ContentEncoding.Add(codificacao);

        ResultadoLeituraPreco resultado = await LeitorPrecoPagina.LerRespostaAsync(
            response,
            _extrator,
            CancellationToken.None);

        Assert.True(resultado.Sucesso);
        Assert.Equal(149.90m, resultado.Preco);
    }

    [Fact]
    public async Task Leitor_DeveAplicarLimiteAoConteudoDescompactado()
    {
        using MemoryStream comprimido = new();
        using (GZipStream compressor = new(comprimido, CompressionMode.Compress, leaveOpen: true))
            compressor.Write(new byte[2_000_001]);

        using HttpResponseMessage response = new(HttpStatusCode.OK)
        {
            Content = new ByteArrayContent(comprimido.ToArray())
        };
        response.Content.Headers.ContentEncoding.Add("gzip");

        ResultadoLeituraPreco resultado = await LeitorPrecoPagina.LerRespostaAsync(
            response,
            _extrator,
            CancellationToken.None);

        Assert.False(resultado.Sucesso);
        Assert.Contains("limite de tamanho", resultado.Erro);
    }
}
