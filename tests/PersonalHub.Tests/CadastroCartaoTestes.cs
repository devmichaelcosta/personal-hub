using PersonalHub.Domain.Enums;
using PersonalHub.Web.Models.ViewModels;
using PersonalHub.Web.ModelBinders;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Primitives;
using System.ComponentModel.DataAnnotations;
using System;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using System.Threading.Tasks;
using Xunit;

namespace PersonalHub.Tests;

public class CadastroCartaoTestes
{
    [Theory]
    [InlineData("45.75")]
    [InlineData("45,75")]
    public async Task BindingDoValorDoItemPreservaCentavosNaCulturaPtBr(string valorEnviado)
    {
        CultureInfo cultura = CultureInfo.GetCultureInfo("pt-BR");
        var form = new FormCollection(new Dictionary<string, StringValues>
        {
            ["ItensCartao[0].Valor"] = valorEnviado
        });
        var valueProvider = new FormValueProvider(BindingSource.Form, form, cultura);
        var metadata = new EmptyModelMetadataProvider().GetMetadataForType(typeof(decimal));
        var contexto = DefaultModelBindingContext.CreateBindingContext(
            new ActionContext(new DefaultHttpContext(), new RouteData(), new ActionDescriptor()),
            valueProvider,
            metadata,
            bindingInfo: null,
            modelName: "ItensCartao[0].Valor");
        var binder = new ItemCartaoValorModelBinder();

        await binder.BindModelAsync(contexto);

        Assert.True(contexto.Result.IsModelSet,
            $"Valor recebido: {valueProvider.GetValue("ItensCartao[0].Valor").FirstValue ?? "<ausente>"}");
        Assert.Equal(45.75m, contexto.Result.Model);
        Assert.Empty(contexto.ModelState.SelectMany(par => par.Value!.Errors));
        Assert.Equal(
            typeof(ItemCartaoValorModelBinder),
            typeof(ItemCartaoCadastroViewModel)
                .GetProperty(nameof(ItemCartaoCadastroViewModel.Valor))!
                .GetCustomAttribute<ModelBinderAttribute>()?.BinderType);
    }

    [Fact]
    public void FaturaCartaoAceitaItensComResponsavelEValorPositivo()
    {
        var model = new CadastroDespesaViewModel
        {
            Tipo = TipoCadastroDespesa.Cartao,
            Titulo = "Fatura novembro",
            Vencimento = new DateTime(2026, 11, 20),
            ItensCartao = [new ItemCartaoCadastroViewModel { Titulo = "Mercado", Valor = 120.50m, UsuarioId = "u1" }]
        };

        Assert.Empty(model.Validate(new ValidationContext(model)));
    }

    [Fact]
    public void FaturaCartaoRejeitaItemSemResponsavelOuValor()
    {
        var model = new CadastroDespesaViewModel
        {
            Tipo = TipoCadastroDespesa.Cartao,
            Titulo = "Fatura novembro",
            Vencimento = new DateTime(2026, 11, 20),
            ItensCartao = [new ItemCartaoCadastroViewModel { Titulo = "Mercado", Valor = 0 }]
        };

        Assert.Contains(model.Validate(new ValidationContext(model)), e => e.MemberNames.Contains(nameof(model.ItensCartao)));
    }

    [Fact]
    public void DashboardFiltraItensCartaoPelosUsuariosSelecionados()
    {
        var itens = new[]
        {
            new ItemCartaoDashboard("Mercado", 120.50m, "Michael", "u1"),
            new ItemCartaoDashboard("Farmácia", 35.25m, "Ana", "u2")
        };

        var selecionados = DespesaDashboard.FiltrarItensCartao(itens, ["u2"]);
        var todos = DespesaDashboard.FiltrarItensCartao(itens, ["u1", "u2"]);

        Assert.Single(selecionados);
        Assert.Equal(35.25m, selecionados.Sum(i => i.Valor));
        Assert.Equal(155.75m, todos.Sum(i => i.Valor));
    }

    [Fact]
    public void DashboardMostraTodosOsItensMesmoQuandoSubtotalEstaFiltrado()
    {
        var itens = new List<ItemCartaoDashboard>
        {
            new("Mercado", 120.50m, "Michael", "u1"),
            new("Farmácia", 35.25m, "Ana", "u2")
        };
        var subtotalDoUsuario = DespesaDashboard.FiltrarItensCartao(itens, ["u2"]).Sum(i => i.Valor);
        var linha = new DespesaDashboard(1, "Fatura", subtotalDoUsuario, new DateTime(2026, 11, 20), 1,
            false, ["Michael", "Ana"], [], cartao: true, itensCartao: itens);

        Assert.Equal(35.25m, linha.Valor);
        Assert.Equal(2, linha.ItensCartao.Count);
    }
}
