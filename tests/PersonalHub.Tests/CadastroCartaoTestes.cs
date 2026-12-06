using PersonalHub.Domain.Enums;
using PersonalHub.Web.Models.ViewModels;
using System.ComponentModel.DataAnnotations;
using System;
using System.Linq;
using System.Collections.Generic;
using Xunit;

namespace PersonalHub.Tests;

public class CadastroCartaoTestes
{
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
