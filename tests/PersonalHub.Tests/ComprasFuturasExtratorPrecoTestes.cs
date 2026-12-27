using System.Threading;
using System.Threading.Tasks;
using PersonalHub.Web.Services.ComprasFuturas;
using Xunit;

namespace PersonalHub.Tests;

public class ComprasFuturasExtratorPrecoTestes
{
    private readonly ExtratorPrecoHtml _extrator = new();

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
    public void Extrair_DeveIgnorarNumerosNoCssAntesDoPrecoDaOferta()
    {
        const string html = """
            <div id="corePrice_feature_div">
                <style>.reinventPriceAccordionT2 .a-price-whole { font-size: 28px; }</style>
                <span class="a-price"><span class="a-offscreen">R$117,90</span></span>
            </div>
            """;

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.True(resultado.Sucesso);
        Assert.Equal(117.90m, resultado.Preco);
    }

    [Theory]
    [InlineData("<style>.price2 { font-size: 28px; }</style>")]
    [InlineData("<script>const price2 = 28;</script>")]
    [InlineData("<!-- <span class='price'>R$ 28,00</span> -->")]
    public void Extrair_NaoDeveConfirmarPrecoAPartirDeCodigo(string codigo)
    {
        string html = $"""<div id="corePrice_feature_div">{codigo}</div>""";

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.False(resultado.Sucesso);
        Assert.Null(resultado.Preco);
    }

    [Fact]
    public void Extrair_NaoDeveConfundirAtributoComInicioDeComentario()
    {
        const string html = """<div data-example="<!--"></div><span class="price">R$117,90</span>""";

        ResultadoLeituraPreco resultado = _extrator.Extrair(html);

        Assert.True(resultado.Sucesso);
        Assert.Equal(117.90m, resultado.Preco);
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
