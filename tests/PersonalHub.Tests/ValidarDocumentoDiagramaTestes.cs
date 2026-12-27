using PersonalHub.Application.CasosUso.Diagramas;
using PersonalHub.Domain.Entidades;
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

    [Fact]
    public void TryNormalize_PreservaArquiteturaERejeitaOMesmoDocumentoEmUml()
    {
        const string documento = """
            {"version":1,"cells":[
              {"id":"cliente","type":"client","x":10,"y":20,"width":148,"height":88},
              {"id":"api","type":"service","x":260,"y":20,"width":164,"height":88,"fill":"#123456"},
              {"id":"rede","type":"group","x":220,"y":0,"width":420,"height":260},
              {"id":"link","type":"flow","sourceId":"cliente","targetId":"api","label":"HTTPS"}
            ]}
            """;

        Assert.True(ValidarDocumentoDiagrama.TryNormalize(documento, out string normalizado, TipoDiagrama.ArquiteturaSistemas));
        Assert.Contains("\"label\":\"HTTPS\"", normalizado);
        Assert.Contains("\"fill\":\"#123456\"", normalizado);
        Assert.False(ValidarDocumentoDiagrama.TryNormalize(documento, out _, TipoDiagrama.AtividadeUml));
    }

    [Theory]
    [InlineData("action", "b")]
    [InlineData("group", "b")]
    [InlineData("service", "ausente")]
    public void TryNormalize_RejeitaElementosOuConexoesIncompativeisComArquitetura(string tipoNo, string destino)
    {
        string documento = $$"""
            {"version":1,"cells":[
              {"id":"a","type":"{{tipoNo}}","x":0,"y":0,"width":164,"height":88},
              {"id":"b","type":"service","x":250,"y":0,"width":164,"height":88},
              {"id":"link","type":"flow","sourceId":"a","targetId":"{{destino}}"}
            ]}
            """;

        Assert.False(ValidarDocumentoDiagrama.TryNormalize(documento, out _, TipoDiagrama.ArquiteturaSistemas));
    }

    [Fact]
    public void TryNormalize_PreservaTextoELinhaComEstiloERejeitaConexaoPorEles()
    {
        const string documento = """
            {"version":1,"cells":[
              {"id":"texto","type":"text","x":10,"y":20,"width":180,"height":48,"label":"API pública","fontSize":24,"labelColor":"#123456"},
              {"id":"linha","type":"line","x":10,"y":90,"width":220,"height":24,"stroke":"#654321","strokeWidth":5,"rotation":90},
              {"id":"api","type":"service","x":300,"y":20,"width":164,"height":88},
              {"id":"fluxo","type":"flow","sourceId":"texto","targetId":"api"}
            ]}
            """;

        Assert.False(ValidarDocumentoDiagrama.TryNormalize(
            documento,
            out _,
            TipoDiagrama.ArquiteturaSistemas));
    }

    [Fact]
    public void TryNormalize_PreservaEstilosValidosDeTextoELinha()
    {
        const string documento = """
            {"version":1,"cells":[
              {"id":"texto","type":"text","x":10,"y":20,"width":180,"height":48,"label":"API pública","fontSize":24,"labelColor":"#123456"},
              {"id":"linha","type":"line","x":10,"y":90,"width":220,"height":24,"stroke":"#654321","strokeWidth":5,"rotation":90},
              {"id":"api","type":"service","x":300,"y":20,"width":164,"height":88}
            ]}
            """;

        Assert.True(ValidarDocumentoDiagrama.TryNormalize(
            documento,
            out string normalizado,
            TipoDiagrama.ArquiteturaSistemas));
        Assert.Contains("\"fontSize\":24", normalizado);
        Assert.Contains("\"labelColor\":\"#123456\"", normalizado);
        Assert.Contains("\"stroke\":\"#654321\"", normalizado);
        Assert.Contains("\"strokeWidth\":5", normalizado);
        Assert.Contains("\"rotation\":90", normalizado);
    }

    [Theory]
    [InlineData("""{"version":1,"cells":[{"id":"texto","type":"text","x":0,"y":0,"width":180,"height":48,"fontSize":97}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"linha","type":"line","x":0,"y":0,"width":220,"height":24,"strokeWidth":0}]}""")]
    [InlineData("""{"version":1,"cells":[{"id":"linha","type":"line","x":0,"y":0,"width":220,"height":24,"rotation":361}]}""")]
    public void TryNormalize_RejeitaEstilosDeTextoELinhaForaDosLimites(string documento)
    {
        Assert.False(ValidarDocumentoDiagrama.TryNormalize(
            documento,
            out _,
            TipoDiagrama.ArquiteturaSistemas));
    }
}
