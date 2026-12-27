using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using PersonalHub.Domain.Entidades;

namespace PersonalHub.Application.CasosUso.Diagramas;

public static partial class ValidarDocumentoDiagrama
{
    private const int TamanhoMaximoDocumento = 1_000_000;
    private const int QuantidadeMaximaCelulas = 500;
    private const int TamanhoMaximoLabel = 250;
    private static readonly HashSet<string> NosAtividade = ["action", "decision", "initial", "final", "lane"];
    private static readonly HashSet<string> NosArquitetura =
        ["client", "service", "database", "cache", "queue", "external", "group"];
    private static readonly HashSet<string> NosComuns = ["text", "line"];
    private static readonly Regex CorHex = new("^#[0-9a-fA-F]{6}$", RegexOptions.Compiled);
    private static readonly Regex Identificador = new("^[a-zA-Z0-9_-]{1,64}$", RegexOptions.Compiled);

    public static bool TryNormalize(
        string? dadosJson,
        out string documentoNormalizado,
        TipoDiagrama tipoDiagrama = TipoDiagrama.AtividadeUml)
    {
        documentoNormalizado = string.Empty;

        HashSet<string>? tiposNo = tipoDiagrama switch
        {
            TipoDiagrama.AtividadeUml => new(NosAtividade.Concat(NosComuns), StringComparer.Ordinal),
            TipoDiagrama.ArquiteturaSistemas => new(NosArquitetura.Concat(NosComuns), StringComparer.Ordinal),
            _ => null
        };
        if (tiposNo is null || string.IsNullOrWhiteSpace(dadosJson) || dadosJson.Length > TamanhoMaximoDocumento)
        {
            return false;
        }

        try
        {
            using JsonDocument documento = JsonDocument.Parse(dadosJson, new JsonDocumentOptions
            {
                MaxDepth = 16,
                AllowTrailingCommas = false,
                CommentHandling = JsonCommentHandling.Disallow
            });

            JsonElement raiz = documento.RootElement;
            if (raiz.ValueKind != JsonValueKind.Object ||
                !raiz.TryGetProperty("version", out JsonElement versao) ||
                versao.ValueKind != JsonValueKind.Number ||
                versao.GetInt32() != 1 ||
                !raiz.TryGetProperty("cells", out JsonElement celulas) ||
                celulas.ValueKind != JsonValueKind.Array ||
                celulas.GetArrayLength() > QuantidadeMaximaCelulas)
            {
                return false;
            }

            var ids = new HashSet<string>(StringComparer.Ordinal);
            var nos = new List<JsonObject>();
            var fluxos = new List<(string Id, string OrigemId, string DestinoId, JsonObject Json)>();

            foreach (JsonElement celula in celulas.EnumerateArray())
            {
                if (celula.ValueKind != JsonValueKind.Object ||
                    !ObterTexto(celula, "id", 64, out string id) ||
                    !Identificador.IsMatch(id) ||
                    !ids.Add(id) ||
                    !ObterTexto(celula, "type", 20, out string tipo))
                {
                    return false;
                }

                if (tipo == "flow")
                {
                    if (!ObterTexto(celula, "sourceId", 64, out string origemId) ||
                        !ObterTexto(celula, "targetId", 64, out string destinoId) ||
                        origemId == destinoId ||
                        !ObterTextoOpcional(celula, "label", TamanhoMaximoLabel, out string label))
                    {
                        return false;
                    }

                    JsonObject fluxo = new()
                    {
                        ["id"] = id,
                        ["type"] = "flow",
                        ["sourceId"] = origemId,
                        ["targetId"] = destinoId,
                        ["label"] = label
                    };

                    if (!TryAdicionarBooleanoOpcional(celula, "usesDefaultColors", fluxo) ||
                        !TryAdicionarBooleanoOpcional(celula, "usesDefaultStroke", fluxo) ||
                        !TryAdicionarBooleanoOpcional(celula, "usesDefaultLabelColor", fluxo) ||
                        !TryAdicionarCor(celula, "stroke", "#ffffff", fluxo) ||
                        !TryAdicionarCor(celula, "labelColor", "#f1f5f3", fluxo) ||
                        !TryAdicionarVertices(celula, fluxo))
                    {
                        return false;
                    }

                    fluxos.Add((id, origemId, destinoId, fluxo));
                    continue;
                }

                if (!tiposNo.Contains(tipo) ||
                    !TryObterNumero(celula, "x", -50_000, 50_000, out double x) ||
                    !TryObterNumero(celula, "y", -50_000, 50_000, out double y) ||
                    !TryObterNumero(celula, "width", 32, 2_000, out double largura) ||
                    !TryObterNumero(celula, "height", 24, 2_000, out double altura) ||
                    !ObterTextoOpcional(celula, "label", TamanhoMaximoLabel, out string texto))
                {
                    return false;
                }

                JsonObject no = new()
                {
                    ["id"] = id,
                    ["type"] = tipo,
                    ["x"] = x,
                    ["y"] = y,
                    ["width"] = largura,
                    ["height"] = altura,
                    ["label"] = texto
                };

                if (!TryAdicionarBooleanoOpcional(celula, "usesDefaultColors", no) ||
                    !TryAdicionarBooleanoOpcional(celula, "usesDefaultFill", no) ||
                    !TryAdicionarBooleanoOpcional(celula, "usesDefaultStroke", no) ||
                    !TryAdicionarBooleanoOpcional(celula, "usesDefaultLabelColor", no) ||
                    !TryAdicionarCor(celula, "fill", EhAgrupador(tipo) ? "#18352a" : "#102019", no) ||
                    !TryAdicionarCor(celula, "stroke", "#00d98b", no) ||
                    !TryAdicionarCor(celula, "labelColor", "#f1f5f3", no))
                {
                    return false;
                }
                if (tipo == "text" &&
                    !TryAdicionarNumeroOpcional(celula, "fontSize", 8, 96, 14, no))
                {
                    return false;
                }
                if (tipo == "line" &&
                    (!TryAdicionarNumeroOpcional(celula, "strokeWidth", 1, 20, 2, no) ||
                     !TryAdicionarNumeroOpcional(celula, "rotation", 0, 360, 0, no)))
                {
                    return false;
                }

                nos.Add(no);
            }

            var nosPorId = nos.ToDictionary(no => (string)no["id"]!, StringComparer.Ordinal);
            foreach (var fluxo in fluxos)
            {
                if (!nosPorId.TryGetValue(fluxo.OrigemId, out JsonObject? origem) ||
                    !nosPorId.TryGetValue(fluxo.DestinoId, out JsonObject? destino) ||
                    !EhNoConectavel((string?)origem["type"]) ||
                    !EhNoConectavel((string?)destino["type"]))
                {
                    return false;
                }
            }

            JsonArray resultadoCelulas = new();
            nos.ForEach(no => resultadoCelulas.Add(no));
            fluxos.ForEach(fluxo => resultadoCelulas.Add(fluxo.Json));
            documentoNormalizado = new JsonObject
            {
                ["version"] = 1,
                ["cells"] = resultadoCelulas
            }.ToJsonString();
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
        catch (InvalidOperationException)
        {
            return false;
        }
        catch (FormatException)
        {
            return false;
        }
    }

    private static bool EhAgrupador(string? tipo) => tipo is "lane" or "group";
    private static bool EhNoConectavel(string? tipo) =>
        !EhAgrupador(tipo) && tipo is not "text" and not "line";

    private static bool TryAdicionarNumeroOpcional(
        JsonElement celula,
        string propriedade,
        double minimo,
        double maximo,
        double padrao,
        JsonObject destino)
    {
        if (!celula.TryGetProperty(propriedade, out JsonElement elemento))
        {
            destino[propriedade] = padrao;
            return true;
        }
        if (elemento.ValueKind != JsonValueKind.Number ||
            !elemento.TryGetDouble(out double valor) ||
            double.IsNaN(valor) ||
            double.IsInfinity(valor) ||
            valor < minimo ||
            valor > maximo)
        {
            return false;
        }

        destino[propriedade] = valor;
        return true;
    }

    private static bool ObterTexto(JsonElement objeto, string propriedade, int limite, out string valor)
    {
        valor = string.Empty;
        return objeto.TryGetProperty(propriedade, out JsonElement elemento) &&
            elemento.ValueKind == JsonValueKind.String &&
            (valor = elemento.GetString() ?? string.Empty).Length > 0 &&
            valor.Length <= limite;
    }

    private static bool ObterTextoOpcional(JsonElement objeto, string propriedade, int limite, out string valor)
    {
        valor = string.Empty;
        if (!objeto.TryGetProperty(propriedade, out JsonElement elemento))
        {
            return true;
        }

        if (elemento.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        valor = elemento.GetString() ?? string.Empty;
        return valor.Length <= limite;
    }

    private static bool TryObterNumero(JsonElement objeto, string propriedade, double minimo, double maximo, out double valor)
    {
        valor = 0;
        return objeto.TryGetProperty(propriedade, out JsonElement elemento) &&
            elemento.ValueKind == JsonValueKind.Number &&
            elemento.TryGetDouble(out valor) &&
            !double.IsNaN(valor) &&
            !double.IsInfinity(valor) &&
            valor >= minimo &&
            valor <= maximo;
    }

    private static bool TryAdicionarCor(JsonElement celula, string propriedade, string padrao, JsonObject destino)
    {
        if (!celula.TryGetProperty(propriedade, out JsonElement elemento))
        {
            destino[propriedade] = padrao;
            return true;
        }

        if (elemento.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        string cor = elemento.GetString() ?? string.Empty;
        if (!CorHex.IsMatch(cor))
        {
            return false;
        }

        destino[propriedade] = cor;
        return true;
    }

    private static bool TryAdicionarBooleanoOpcional(JsonElement celula, string propriedade, JsonObject destino)
    {
        if (!celula.TryGetProperty(propriedade, out JsonElement elemento))
        {
            return true;
        }

        if (elemento.ValueKind != JsonValueKind.True && elemento.ValueKind != JsonValueKind.False)
        {
            return false;
        }

        destino[propriedade] = elemento.GetBoolean();
        return true;
    }

    private static bool TryAdicionarVertices(JsonElement celula, JsonObject destino)
    {
        if (!celula.TryGetProperty("vertices", out JsonElement vertices))
        {
            destino["vertices"] = new JsonArray();
            return true;
        }

        if (vertices.ValueKind != JsonValueKind.Array || vertices.GetArrayLength() > 20)
        {
            return false;
        }

        JsonArray resultado = new();
        foreach (JsonElement vertice in vertices.EnumerateArray())
        {
            if (vertice.ValueKind != JsonValueKind.Object ||
                !TryObterNumero(vertice, "x", -50_000, 50_000, out double x) ||
                !TryObterNumero(vertice, "y", -50_000, 50_000, out double y))
            {
                return false;
            }

            resultado.Add(new JsonObject
            {
                ["x"] = JsonValue.Create(x),
                ["y"] = JsonValue.Create(y)
            });
        }

        destino["vertices"] = resultado;
        return true;
    }
}
