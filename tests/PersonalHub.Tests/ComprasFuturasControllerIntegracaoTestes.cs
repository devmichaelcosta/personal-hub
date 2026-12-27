using System.Collections.Generic;
using System;
using System.Linq;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using PersonalHub.Domain.Entidades;
using PersonalHub.Domain.Enums;
using PersonalHub.Infrastructure.Data;
using PersonalHub.Web.Controllers;
using PersonalHub.Web.Models.ViewModels;
using PersonalHub.Web.Services.ComprasFuturas;
using Xunit;

namespace PersonalHub.Tests;

public sealed class ComprasFuturasControllerIntegracaoTestes
{
    [SqlServerIntegrationFact]
    public async Task FluxoCompleto_DeveCadastrarVerificarEditarEAtualizarLinksEStatus()
    {
        await using BancoSqlServerTeste banco = await BancoSqlServerTeste.CriarAsync(
            Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION"));
        Usuario usuario = await banco.CriarUsuarioAsync("fluxo", "compras-it");
        using ServiceProvider provider = CriarIdentityProvider(banco.ConnectionString);
        LeitorFalso leitor = new();
        UserManager<Usuario> userManager = provider.GetRequiredService<UserManager<Usuario>>();
        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext,
                userManager,
                new ServicoVerificacaoCompraFutura(requestContext, leitor),
                usuario.Id);
            IActionResult cadastro = await controller.Cadastrar(
                new CadastroCompraFuturaViewModel
                {
                    NomeProduto = "Produto ponta a ponta",
                    PrecoAlvo = 750m,
                    Prioridade = PrioridadeCompraFutura.Alta,
                    Links = ["https://loja.example/produto"]
                },
                CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(cadastro);
        }

        CompraFutura compra = await banco.Context.ComprasFuturas
            .Include(item => item.Links)
            .SingleAsync(item => item.UsuarioId == usuario.Id);
        CompraFuturaLink linkInicial = Assert.Single(compra.Links);

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext,
                userManager,
                new ServicoVerificacaoCompraFutura(requestContext, leitor),
                usuario.Id);
            IActionResult verificacao = await controller.Verificar(compra.Id, linkInicial.Id, CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(verificacao);
        }
        await banco.Context.Entry(linkInicial).ReloadAsync();
        Assert.Equal(699.90m, linkInicial.PrecoAtual);
        Assert.Null(linkInicial.ErroUltimaVerificacao);
        Assert.Single(await banco.Context.ComprasFuturasHistoricoPrecos.ToListAsync());

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext, userManager, new ServicoVerificacaoCompraFutura(requestContext, leitor), usuario.Id);
            IActionResult edicao = await controller.Editar(
                compra.Id,
                "Produto editado",
                680m,
                PrioridadeCompraFutura.Normal,
                CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(edicao);
        }
        await banco.Context.Entry(compra).ReloadAsync();
        Assert.Equal("Produto editado", compra.NomeProduto);

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext, userManager, new ServicoVerificacaoCompraFutura(requestContext, leitor), usuario.Id);
            IActionResult adicaoLink = await controller.AdicionarLink(
                compra.Id,
                "https://outra-loja.example/produto",
                CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(adicaoLink);
        }
        List<CompraFuturaLink> linksPersistidos = await banco.Context.ComprasFuturasLinks
            .AsNoTracking()
            .Where(item => item.CompraFuturaId == compra.Id)
            .ToListAsync();
        Assert.Equal(2, linksPersistidos.Count);
        CompraFuturaLink segundoLink = linksPersistidos.Single(item => item.Id != linkInicial.Id);

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext, userManager, new ServicoVerificacaoCompraFutura(requestContext, leitor), usuario.Id);
            IActionResult remocaoLink = await controller.RemoverLink(compra.Id, segundoLink.Id, CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(remocaoLink);
        }
        Assert.Single(await banco.Context.ComprasFuturasLinks.ToListAsync());

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext, userManager, new ServicoVerificacaoCompraFutura(requestContext, leitor), usuario.Id);
            IActionResult cancelamento = await controller.AtualizarStatus(
                compra.Id,
                StatusCompraFutura.Cancelada,
                CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(cancelamento);
        }
        await banco.Context.Entry(compra).ReloadAsync();
        Assert.Equal(StatusCompraFutura.Cancelada, compra.Status);

        await using (PersonalHubContext requestContext = CriarContext(banco.ConnectionString))
        {
            ComprasFuturasController controller = CriarController(
                requestContext, userManager, new ServicoVerificacaoCompraFutura(requestContext, leitor), usuario.Id);
            IActionResult retomada = await controller.AtualizarStatus(
                compra.Id,
                StatusCompraFutura.Acompanhando,
                CancellationToken.None);
            Assert.IsType<RedirectToActionResult>(retomada);
        }
        await banco.Context.Entry(compra).ReloadAsync();
        Assert.Equal(StatusCompraFutura.Acompanhando, compra.Status);
        await banco.Context.Entry(linkInicial).ReloadAsync();
        Assert.True(linkInicial.ProximaVerificacaoEmUtc >= DateTime.UtcNow.AddMinutes(-1));
    }

    [SqlServerIntegrationFact]
    public async Task Index_DeveExibirSomenteComprasDoUsuarioAutenticado()
    {
        await using BancoSqlServerTeste banco = await BancoSqlServerTeste.CriarAsync(
            Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION"));
        Usuario dono = await banco.CriarUsuarioAsync("dono", "compras-it");
        Usuario outroUsuario = await banco.CriarUsuarioAsync("outro", "compras-it");
        banco.Context.ComprasFuturas.AddRange(
            new CompraFutura
            {
                UsuarioId = dono.Id,
                NomeProduto = "Produto privado",
                Links = [new CompraFuturaLink { Url = "https://loja.example/produto", Loja = "loja.example" }]
            },
            new CompraFutura
            {
                UsuarioId = outroUsuario.Id,
                NomeProduto = "Produto de outra conta",
                Links = [new CompraFuturaLink { Url = "https://outra.example/produto", Loja = "outra.example" }]
            });
        await banco.Context.SaveChangesAsync();

        using ServiceProvider provider = CriarIdentityProvider(banco.ConnectionString);
        UserManager<Usuario> userManager = provider.GetRequiredService<UserManager<Usuario>>();
        ServicoVerificacaoCompraFutura verificacao = new(banco.Context, new LeitorFalso());
        ComprasFuturasController controller = new(banco.Context, userManager, verificacao)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.NameIdentifier, dono.Id)],
                        authenticationType: "test"))
                }
            }
        };

        IActionResult resultado = await controller.Index(CancellationToken.None);

        ViewResult view = Assert.IsType<ViewResult>(resultado);
        ComprasFuturasIndexViewModel model = Assert.IsType<ComprasFuturasIndexViewModel>(view.Model);
        CompraFuturaItemViewModel produto = Assert.Single(model.Compras);
        Assert.Equal("Produto privado", produto.NomeProduto);
    }

    [SqlServerIntegrationFact]
    public async Task AtualizarStatus_DeveRecusarCompraDeOutroUsuario()
    {
        await using BancoSqlServerTeste banco = await BancoSqlServerTeste.CriarAsync(
            Environment.GetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION"));
        Usuario dono = await banco.CriarUsuarioAsync("dono", "compras-it");
        Usuario visitante = await banco.CriarUsuarioAsync("visitante", "compras-it");
        CompraFutura compra = new() { UsuarioId = dono.Id, NomeProduto = "Produto privado" };
        banco.Context.ComprasFuturas.Add(compra);
        await banco.Context.SaveChangesAsync();

        using ServiceProvider provider = CriarIdentityProvider(banco.ConnectionString);
        ComprasFuturasController controller = new(
            banco.Context,
            provider.GetRequiredService<UserManager<Usuario>>(),
            new ServicoVerificacaoCompraFutura(banco.Context, new LeitorFalso()))
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        [new Claim(ClaimTypes.NameIdentifier, visitante.Id)],
                        authenticationType: "test"))
                }
            }
        };

        IActionResult resultado = await controller.AtualizarStatus(compra.Id, StatusCompraFutura.Comprada, CancellationToken.None);

        Assert.IsType<NotFoundResult>(resultado);
        await banco.Context.Entry(compra).ReloadAsync();
        Assert.Equal(StatusCompraFutura.Acompanhando, compra.Status);
    }

    private static ServiceProvider CriarIdentityProvider(string connectionString)
    {
        ServiceCollection services = new();
        services.AddLogging();
        services.AddSingleton<IConfiguration>(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:ContextConnection"] = connectionString
            })
            .Build());
        services.AddDbContext<PersonalHubContext>();
        services.AddIdentityCore<Usuario>().AddRoles<TipoUsuario>().AddEntityFrameworkStores<PersonalHubContext>();
        return services.BuildServiceProvider();
    }

    private static ComprasFuturasController CriarController(
        PersonalHubContext context,
        UserManager<Usuario> userManager,
        ServicoVerificacaoCompraFutura verificacao,
        string usuarioId)
    {
        DefaultHttpContext httpContext = new()
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim(ClaimTypes.NameIdentifier, usuarioId)],
                authenticationType: "test"))
        };
        ComprasFuturasController controller = new(context, userManager, verificacao)
        {
            ControllerContext = new ControllerContext { HttpContext = httpContext },
            TempData = new TempDataDictionary(httpContext, new TempDataProviderFalso())
        };
        return controller;
    }

    private static PersonalHubContext CriarContext(string connectionString) =>
        new(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:ContextConnection"] = connectionString
            })
            .Build());

    private sealed class TempDataProviderFalso : ITempDataProvider
    {
        public IDictionary<string, object> LoadTempData(HttpContext context) => new Dictionary<string, object>();

        public void SaveTempData(HttpContext context, IDictionary<string, object> values)
        {
        }
    }

    private sealed class LeitorFalso : ILeitorPrecoPagina
    {
        public Task<ResultadoLeituraPreco> LerAsync(string url, CancellationToken cancellationToken) =>
            Task.FromResult(new ResultadoLeituraPreco(true, "Produto lido", 699.90m, true, null));
    }
}
