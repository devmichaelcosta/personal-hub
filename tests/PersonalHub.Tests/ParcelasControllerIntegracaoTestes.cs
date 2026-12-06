using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PersonalHub.Domain.Entidades;
using PersonalHub.Web.Controllers;
using Xunit;

namespace PersonalHub.Tests;

public sealed class ParcelasControllerIntegracaoTestes
{
    [SqlServerIntegrationFact]
    public async Task MarcarComoPagaAtualizaEReverteParcela()
    {
        await using BancoSqlServerTeste banco = await BancoSqlServerTeste.CriarAsync(
            Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION"));
        Usuario usuario = await banco.CriarUsuarioAsync("parcela", "parcelas-it");
        Despesa despesa = new(
            0,
            "Despesa de integração",
            1,
            25m,
            string.Empty,
            new DateTime(2026, 12, 1),
            new List<string> { usuario.Id },
            new List<Tag>());
        banco.Context.Despesas.Add(despesa);
        await banco.Context.SaveChangesAsync();

        Parcela parcela = Assert.Single(despesa.Parcelas);
        ParcelasController controller = new(banco.Context);

        await controller.MarcarComoPaga(parcelaId: parcela.Id, pago: true);
        await banco.Context.Entry(parcela).ReloadAsync();
        Assert.True(parcela.Pago);

        await controller.MarcarComoPaga(parcelaId: parcela.Id, pago: false);
        await banco.Context.Entry(parcela).ReloadAsync();
        Assert.False(parcela.Pago);
    }

    [SqlServerIntegrationFact]
    public async Task MarcarComoPagaAtualizaEReverteOcorrenciaRecorrente()
    {
        await using BancoSqlServerTeste banco = await BancoSqlServerTeste.CriarAsync(
            Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION"));
        Usuario usuario = await banco.CriarUsuarioAsync("ocorrencia", "parcelas-it");
        Despesa despesa = new(
            0,
            "Despesa recorrente de integração",
            1,
            25m,
            string.Empty,
            new DateTime(2026, 12, 1),
            new List<string> { usuario.Id },
            new List<Tag>())
        {
            Recorrente = true,
            QtdParcelas = 0
        };
        despesa.Parcelas.Clear();
        banco.Context.Despesas.Add(despesa);
        await banco.Context.SaveChangesAsync();

        OcorrenciaDespesaRecorrente ocorrencia = new(
            despesa.Id,
            new DateTime(2026, 12, 1),
            new DateTime(2026, 12, 1),
            25m);
        banco.Context.OcorrenciasDespesasRecorrentes.Add(ocorrencia);
        await banco.Context.SaveChangesAsync();

        ParcelasController controller = new(banco.Context);

        await controller.MarcarComoPaga(pago: true, ocorrenciaId: ocorrencia.Id);
        await banco.Context.Entry(ocorrencia).ReloadAsync();
        Assert.True(ocorrencia.Pago);

        await controller.MarcarComoPaga(pago: false, ocorrenciaId: ocorrencia.Id);
        await banco.Context.Entry(ocorrencia).ReloadAsync();
        Assert.False(ocorrencia.Pago);
    }

}

public sealed class SqlServerIntegrationFactAttribute : FactAttribute
{
    public SqlServerIntegrationFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION")))
            Skip = "Defina PERSONALHUB_INTEGRATION_TEST_CONNECTION para executar a integração SQL Server.";
    }
}
