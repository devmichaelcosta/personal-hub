using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace PersonalHub.Web.Services.ComprasFuturas;

public sealed class ExtratorPrecoHtml
{
    private static readonly Regex ScriptJsonLd = new(
        "<script\\b[^>]*type\\s*=\\s*['\"]application/ld\\+json['\"][^>]*>(.*?)</script\\s*>",
        RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.Compiled);
    private static readonly Regex Tag = new("<[^>]+>", RegexOptions.Compiled);
    private static readonly Regex TagsCodigoEComentarios = new(
        """
        <!--.*?(?:-->|\z)|<(?<bloco>style|script)(?=[\s>])(?:[^"'<>]|"[^"]*"|'[^']*')*>.*?(?:</\k<bloco>\s*>|\z)|(?<tag></?[a-z](?:[^"'<>]|"[^"]*"|'[^']*')*>)
        """,
        RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.Compiled);
    private static readonly Regex PrecoEmElemento = new(
        "<(?<tag>span|div|p|strong)[^>]*(?:class|id)\\s*=\\s*['\"][^'\"]*(?:price|preco|valor)[^'\"]*['\"][^>]*>(?<conteudo>.*?)</\\k<tag>\\s*>",
        RegexOptions.IgnoreCase | RegexOptions.Singleline | RegexOptions.Compiled);
    private static readonly Regex Atributo = new(
        "(?<nome>[\\w:-]+)\\s*=\\s*(?:\"(?<duplo>[^\"]*)\"|'(?<simples>[^']*)'|(?<semaspas>[^\\s>]+))",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);
    private static readonly Regex TextoPreco = new(
        @"(?<![\d])(?:R\$\s*)?(?<valor>\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)(?![\d])",
        RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public ResultadoLeituraPreco Extrair(string html)
    {
        if (string.IsNullOrWhiteSpace(html))
            return Falha("A página não retornou conteúdo.");

        string nome = ObterTitulo(html) ?? string.Empty;

        foreach (Match script in ScriptJsonLd.Matches(html))
        {
            try
            {
                using JsonDocument json = JsonDocument.Parse(WebUtility.HtmlDecode(script.Groups[1].Value));
                if (TentarExtrairOferta(json.RootElement, out decimal preco, out bool? disponivel, out string? nomeJson))
                    return new(true, nomeJson ?? nome, preco, disponivel, null);
            }
            catch (JsonException)
            {
                // Uma tag JSON-LD malformada não impede a leitura das demais fontes públicas.
            }
        }

        foreach (Match match in Regex.Matches(html, "<meta\\b[^>]*>|<[^>]+\\bitemprop\\s*=\\s*['\"]price['\"][^>]*>", RegexOptions.IgnoreCase))
        {
            Dictionary<string, string> atributos = LerAtributos(match.Value);
            string propriedade = Obter(atributos, "property") ?? Obter(atributos, "name") ?? Obter(atributos, "itemprop") ?? string.Empty;
            string? valor = Obter(atributos, "content") ?? Obter(atributos, "value");
            bool ePreco = propriedade.Equals("price", StringComparison.OrdinalIgnoreCase)
                || propriedade.Equals("product:price:amount", StringComparison.OrdinalIgnoreCase)
                || propriedade.Equals("og:price:amount", StringComparison.OrdinalIgnoreCase);

            if (ePreco && TentarLerPreco(valor, out decimal precoMeta))
                return new(true, nome, precoMeta, null, null);
        }

        string htmlSemCodigo = TagsCodigoEComentarios.Replace(html,
            match => match.Groups["tag"].Success ? match.Value : " ");
        foreach (Match match in PrecoEmElemento.Matches(htmlSemCodigo))
        {
            string identificador = match.Value[..Math.Min(match.Value.Length, 300)];
            if (Regex.IsMatch(identificador, "old|original|installment|parcel|from-price|de-price", RegexOptions.IgnoreCase))
                continue;

            string textoPreco = Tag.Replace(match.Groups["conteudo"].Value, " ");
            if (TentarLerPreco(textoPreco, out decimal precoElemento))
                return new(true, nome, precoElemento, null, null);
        }

        return Falha("A página não expôs um preço identificável em dados públicos. A loja pode carregar o preço por JavaScript ou exigir uma variante.");
    }

    private static bool TentarExtrairOferta(JsonElement elemento, out decimal preco, out bool? disponivel, out string? nome)
    {
        preco = 0;
        disponivel = null;
        nome = null;

        if (elemento.ValueKind == JsonValueKind.Array)
        {
            foreach (JsonElement item in elemento.EnumerateArray())
                if (TentarExtrairOferta(item, out preco, out disponivel, out nome))
                    return true;
            return false;
        }

        if (elemento.ValueKind != JsonValueKind.Object)
            return false;

        nome = ObterTexto(elemento, "name");
        JsonElement ofertas;
        if (elemento.TryGetProperty("@type", out JsonElement tipo) &&
            TipoContem(tipo, "Offer", "AggregateOffer") &&
            (elemento.TryGetProperty("price", out ofertas) ||
             elemento.TryGetProperty("lowPrice", out ofertas) ||
             elemento.TryGetProperty("priceSpecification", out ofertas)))
        {
            if (ofertas.ValueKind == JsonValueKind.Object)
            {
                if (ofertas.TryGetProperty("price", out JsonElement precoEspecificado))
                    ofertas = precoEspecificado;
                else if (ofertas.TryGetProperty("lowPrice", out JsonElement precoMinimo))
                    ofertas = precoMinimo;
            }

            if (TentarLerPreco(ofertas.ToString(), out preco))
            {
                if (elemento.TryGetProperty("availability", out JsonElement disponibilidade))
                {
                    string texto = disponibilidade.ToString();
                    disponivel = texto.Contains("OutOfStock", StringComparison.OrdinalIgnoreCase)
                        ? false
                        : texto.Contains("InStock", StringComparison.OrdinalIgnoreCase) ? true : null;
                }
                return true;
            }
        }

        foreach (JsonProperty propriedade in elemento.EnumerateObject())
        {
            if (propriedade.Value.ValueKind is JsonValueKind.Object or JsonValueKind.Array &&
                TentarExtrairOferta(propriedade.Value, out preco, out disponivel, out string? nomeFilho))
            {
                nome ??= nomeFilho;
                return true;
            }
        }

        return false;
    }

    private static bool TipoContem(JsonElement tipo, params string[] esperados)
    {
        IEnumerable<string> tipos = tipo.ValueKind == JsonValueKind.Array
            ? tipo.EnumerateArray().Select(item => item.ToString())
            : [tipo.ToString()];
        return tipos.Any(valor => esperados.Any(esperado =>
            valor.Equals(esperado, StringComparison.OrdinalIgnoreCase) ||
            valor.EndsWith("/" + esperado, StringComparison.OrdinalIgnoreCase)));
    }

    private static Dictionary<string, string> LerAtributos(string tag)
    {
        Dictionary<string, string> atributos = new(StringComparer.OrdinalIgnoreCase);
        foreach (Match atributo in Atributo.Matches(tag))
        {
            string valor = atributo.Groups["duplo"].Success ? atributo.Groups["duplo"].Value
                : atributo.Groups["simples"].Success ? atributo.Groups["simples"].Value
                : atributo.Groups["semaspas"].Value;
            atributos[atributo.Groups["nome"].Value] = WebUtility.HtmlDecode(valor);
        }
        return atributos;
    }

    private static string? Obter(Dictionary<string, string> atributos, string nome) =>
        atributos.TryGetValue(nome, out string? valor) ? valor : null;

    private static string? ObterTitulo(string html)
    {
        Match titulo = Regex.Match(html, "<title\\b[^>]*>(.*?)</title\\s*>", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        string texto = WebUtility.HtmlDecode(Tag.Replace(titulo.Success ? titulo.Groups[1].Value : string.Empty, " ")).Trim();
        return string.IsNullOrWhiteSpace(texto) ? null : texto[..Math.Min(texto.Length, 200)];
    }

    private static string? ObterTexto(JsonElement objeto, string propriedade) =>
        objeto.TryGetProperty(propriedade, out JsonElement valor) && valor.ValueKind == JsonValueKind.String
            ? valor.GetString()
            : null;

    private static bool TentarLerPreco(string? texto, out decimal preco)
    {
        preco = 0;
        if (string.IsNullOrWhiteSpace(texto))
            return false;

        Match match = TextoPreco.Match(WebUtility.HtmlDecode(texto));
        if (!match.Success)
            return false;

        string valor = match.Groups["valor"].Value;
        if (valor.Contains(','))
            valor = valor.Replace(".", string.Empty).Replace(',', '.');
        else if (valor.Count(caractere => caractere == '.') > 1)
            valor = valor.Replace(".", string.Empty);
        else if (valor.Contains('.') && valor.Split('.').Last().Length == 3)
            valor = valor.Replace(".", string.Empty);

        return decimal.TryParse(valor, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out preco)
            && preco > 0 && preco <= 100_000_000;
    }

    private static ResultadoLeituraPreco Falha(string mensagem) => new(false, null, null, null, mensagem);
}
