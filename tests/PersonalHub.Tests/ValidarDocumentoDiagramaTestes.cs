using PersonalHub.Application.CasosUso.Diagramas;
using System.Text.Json;
using Xunit;

namespace PersonalHub.Tests;

public class ValidarDocumentoDiagramaTestes
{
    [Fact]
    public void TryNormalize_DocumentoValidoPreservaElementosFluxosECoordenadas()
    {
        const string documento = """
            {
              "version": 1,
              "cells": [
                { "id": "inicio", "type": "initial", "x": 20, "y": 30, "width": 48, "height": 48 },
                { "id": "acao", "type": "action", "x": 140, "y": 30, "width": 164, "height": 72, "label": "Validar pedido", "fill": "#123456" },
                { "id": "fluxo-1", "type": "flow", "sourceId": "inicio", "targetId": "acao", "label": "[válido]", "vertices": [{ "x": 100, "y": 50 }] }
              ]
            }
            """;

        bool valido = ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado);

        Assert.True(valido);
        Assert.Contains("\"label\":\"Validar pedido\"", normalizado);
        Assert.Contains("\"sourceId\":\"inicio\"", normalizado);
        Assert.Contains("\"x\":100", normalizado);
    }

    [Theory]
    [InlineData("""{"version":2,"cells":[]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"x","type":"script","x":0,"y":0,"width":100,"height":50}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"x","type":"action","x":0,"y":0,"width":100,"height":50,"fill":"url(javascript:alert(1))"}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"x","type":"action","x":0,"y":0,"width":100,"height":50,"labelColor":"url(javascript:alert(1))"}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"x","type":"action","x":0,"y":0,"width":100,"height":50},{"id":"f","type":"flow","sourceId":"x","targetId":"ausente"}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"lane","type":"lane","x":0,"y":0,"width":300,"height":200},{"id":"action","type":"action","x":40,"y":60,"width":164,"height":72},{"id":"f","type":"flow","sourceId":"lane","targetId":"action"}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"action","type":"action","x":40,"y":60,"width":164,"height":72},{"id":"lane","type":"lane","x":0,"y":0,"width":300,"height":200},{"id":"f","type":"flow","sourceId":"action","targetId":"lane"}]}""")]
    public void TryNormalize_DocumentoInvalidoEhRejeitado(string documento)
    {
        bool valido = ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado);

        Assert.False(valido);
        Assert.Empty(normalizado);
    }

    [Fact]
    public void TryNormalize_DescartaCamposExtrasNaoPermitidos()
    {
        const string documento = """
            {
              "version": 1,
              "cells": [
                { "id": "acao", "type": "action", "x": 0, "y": 0, "width": 164, "height": 72,
                  "label": "<script>alert(1)</script>", "onload": "alert(1)", "attrs": { "href": "javascript:alert(1)" } }
              ],
              "callback": "alert(1)"
            }
            """;

        bool valido = ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado);

        Assert.True(valido);
        Assert.DoesNotContain("onload", normalizado);
        Assert.DoesNotContain("callback", normalizado);
        using JsonDocument documentoNormalizado = JsonDocument.Parse(normalizado);
        Assert.Equal(
            "<script>alert(1)</script>",
            documentoNormalizado.RootElement.GetProperty("cells")[0].GetProperty("label").GetString());
    }

    [Fact]
    public void TryNormalize_PreservaIndicadorDeCoresPadrao()
    {
        const string documento = """
            {
              "version": 1,
              "cells": [
                { "id": "acao", "type": "action", "x": 0, "y": 0, "width": 164, "height": 72,
                  "usesDefaultColors": true }
              ]
            }
            """;

        bool valido = ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado);

        Assert.True(valido);
        using JsonDocument resultado = JsonDocument.Parse(normalizado);
        Assert.True(resultado.RootElement.GetProperty("cells")[0].GetProperty("usesDefaultColors").GetBoolean());
    }

    [Fact]
    public void TryNormalize_PreservaCoresIndependentesDePreenchimentoBordaELabel()
    {
        const string documento = """
            {
              "version": 1,
              "cells": [
                { "id": "acao", "type": "action", "x": 0, "y": 0, "width": 164, "height": 72,
                  "usesDefaultFill": true, "usesDefaultStroke": false, "usesDefaultLabelColor": false,
                  "fill": "#102019", "stroke": "#ff8800", "labelColor": "#ffffff" },
                { "id": "fluxo", "type": "flow", "sourceId": "acao", "targetId": "fim",
                  "usesDefaultStroke": true, "usesDefaultLabelColor": false, "labelColor": "#ffff00" },
                { "id": "fim", "type": "final", "x": 220, "y": 0, "width": 48, "height": 48 }
              ]
            }
            """;

        Assert.True(ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado));
        using JsonDocument resultado = JsonDocument.Parse(normalizado);
        JsonElement acao = resultado.RootElement.GetProperty("cells")[0];
        JsonElement fluxo = resultado.RootElement.GetProperty("cells")[2];
        Assert.Equal("#ff8800", acao.GetProperty("stroke").GetString());
        Assert.Equal("#ffffff", acao.GetProperty("labelColor").GetString());
        Assert.True(acao.GetProperty("usesDefaultFill").GetBoolean());
        Assert.False(acao.GetProperty("usesDefaultStroke").GetBoolean());
        Assert.Equal("#ffffff", fluxo.GetProperty("stroke").GetString());
        Assert.Equal("#ffff00", fluxo.GetProperty("labelColor").GetString());
    }
}
