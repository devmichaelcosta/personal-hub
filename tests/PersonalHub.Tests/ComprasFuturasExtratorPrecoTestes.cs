using System.IO;
using System.IO.Compression;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using PersonalHub.Web.Services.ComprasFuturas;
using Xunit;

namespace PersonalHub.Tests;

public class ComprasFuturasExtratorPrecoTestes
{
    private readonly ExtratorPrecoHtml _extrator = new();

    [Theory]
    [InlineData("gzip")]
    [InlineData("deflate")]
    [InlineData("br")]
    public void Leitor_DeveDescompactarCorpoComprimido(string codificacao)
    {
        const string html = "<html><script type=\"application/ld+json\">{\"@type\":\"Product\",\"offers\":{\"@type\":\"Offer\",\"price\":149.9}}</script></html>";
        using MemoryStream comprimido = new();
        using (Stream compressor = codificacao switch
        {
            "gzip" => new GZipStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            "deflate" => new DeflateStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            "br" => new BrotliStream(comprimido, CompressionMode.Compress, leaveOpen: true),
            _ => throw new System.ArgumentOutOfRangeException(nameof(codificacao))
        })
        {
            compressor.Write(Encoding.UTF8.GetBytes(html));
        }

        using Stream descompactado = LeitorPrecoPagina.DescompactarConteudo(
            new MemoryStream(comprimido.ToArray()),
            [codificacao]);
        using StreamReader reader = new(descompactado, Encoding.UTF8);

        ResultadoLeituraPreco resultado = _extrator.Extrair(reader.ReadToEnd());

        Assert.True(resultado.Sucesso);
        Assert.Equal(149.90m, resultado.Preco);
    }

    [Fact]
    public void Extrair_DeveLerOfertaJsonLdEDisponibilidade()
    {
        const string html = """
            <html><head><title>Fone de exemplo</title>
            <script type="application/ld+json">
            {"@context":"https://schema.org","@type":"Product","name":"Fone de exemplo","offers":{"@type":"Offer","priceCurrency":"BRL","price":"1.899,90","availability":"https://schema.org/InStock"}}
            </script></head></html>
            """;

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.True(resultado.Sucesso);
        Assert.Equal("Fone de exemplo", resultado.NomeProduto);
        Assert.Equal(1899.90m, resultado.Preco);
        Assert.True(resultado.Disponivel);
    }

    [Fact]
    public void Extrair_DeveLerMetadadoDePrecoComSeparadorBrasileiro()
    {
        const string html = """
            <html><head><title>Produto</title>
            <meta content="249,90" property="product:price:amount">
            </head></html>
            """;

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.True(resultado.Sucesso);
        Assert.Equal(249.90m, resultado.Preco);
    }

    [Fact]
    public void Extrair_DeveLerElementoDePrecoSemSelecionarPrecoOriginal()
    {
        const string html = """
            <html><head><title>Produto</title></head>
            <body><span class="price-old">R$ 999,90</span><strong class="product-price">R$ 799,90</strong></body></html>
            """;

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.True(resultado.Sucesso);
        Assert.Equal(799.90m, resultado.Preco);
    }

    [Fact]
    public void Extrair_SemPrecoDeveRetornarFalhaExplicita()
    {
        ResultadoLeituraPreco resultado = _extrator.Extrair("<html><title>Produto</title><body>Consulte disponibilidade.</body></html>");

        Assert.False(resultado.Sucesso);
        Assert.Null(resultado.Preco);
        Assert.Contains("não expôs um preço", resultado.Erro);
    }

    [Theory]
    [InlineData("http://127.0.0.1/")]
    [InlineData("http://localhost/")]
    [InlineData("http://192.168.1.10/")]
    [InlineData("http://[::1]/")]
    public async Task Leitor_NaoDeveAcessarEnderecoLocal(string url)
    {
        LeitorPrecoPagina leitor = new(new ExtratorPrecoHtml());

        ResultadoLeituraPreco resultado = await leitor.LerAsync(url, CancellationToken.None);

        Assert.False(resultado.Sucesso);
        Assert.Contains("não público", resultado.Erro);
    }
}
