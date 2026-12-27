using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PersonalHub.Domain.Entidades;
using PersonalHub.Domain.Enums;
using PersonalHub.Infrastructure.Data;
using PersonalHub.Web.Models.ViewModels;
using PersonalHub.Web.Services.ComprasFuturas;

namespace PersonalHub.Web.Controllers;

[Authorize]
public class ComprasFuturasController(
    PersonalHubContext context,
    UserManager<Usuario> userManager,
    ServicoVerificacaoCompraFutura servicoVerificacao) : Controller
{
    [HttpGet("/ComprasFuturas")]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();

        List<CompraFutura> compras = await context.ComprasFuturas
            .AsNoTracking()
            .Where(compra => compra.UsuarioId == usuarioId)
            .Include(compra => compra.Links)
            .ThenInclude(link => link.Historico)
            .OrderBy(compra => compra.Status)
            .ThenByDescending(compra => compra.Prioridade)
            .ThenByDescending(compra => compra.AtualizadaEmUtc)
            .ToListAsync(cancellationToken);

        List<CompraFuturaItemViewModel> itens = compras.Select(compra =>
        {
            decimal? menorPreco = compra.Links
                .Where(link => link.PrecoAtual.HasValue)
                .Select(link => link.PrecoAtual)
                .Min();
            return new CompraFuturaItemViewModel
            {
                Id = compra.Id,
                NomeProduto = compra.NomeProduto,
                Prioridade = compra.Prioridade.ToString(),
                Status = compra.Status.ToString(),
                PrecoAlvo = compra.PrecoAlvo,
                PrecoAlvoAtingido = compra.PrecoAlvo.HasValue && menorPreco.HasValue && menorPreco.Value <= compra.PrecoAlvo.Value,
                Links = compra.Links
                    .OrderBy(link => link.PrecoAtual ?? decimal.MaxValue)
                    .Select(link => new CompraFuturaLinkViewModel
                    {
                        Id = link.Id,
                        Url = link.Url,
                        Loja = link.Loja,
                        PrecoAtual = link.PrecoAtual,
                        Disponivel = link.Disponivel,
                        VerificadoEmUtc = link.VerificadoEmUtc,
                        ErroUltimaVerificacao = link.ErroUltimaVerificacao,
                        Historico = link.Historico
                            .OrderByDescending(preco => preco.ObservadoEmUtc)
                            .Take(10)
                            .OrderBy(preco => preco.ObservadoEmUtc)
                            .Select(preco => new CompraFuturaPrecoViewModel
                            {
                                Preco = preco.Preco,
                                ObservadoEmUtc = preco.ObservadoEmUtc
                            })
                            .ToList()
                    })
                    .ToList()
            };
        }).ToList();

        return View(new ComprasFuturasIndexViewModel
        {
            Compras = itens,
            TotalAcompanhando = compras.Count(compra => compra.Status == StatusCompraFutura.Acompanhando),
            TotalPrecoAtingido = itens.Count(compra => compra.Status == nameof(StatusCompraFutura.Acompanhando) && compra.PrecoAlvoAtingido)
        });
    }

    [HttpPost("/ComprasFuturas/Cadastrar")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Cadastrar(CadastroCompraFuturaViewModel model, CancellationToken cancellationToken)
    {
        List<string> urls = NormalizarUrls(model.Links);
        if (urls.Count == 0)
            ModelState.AddModelError(nameof(model.Links), "Adicione ao menos um link de produto.");
        if (urls.Count > 10)
            ModelState.AddModelError(nameof(model.Links), "Você pode acompanhar até 10 lojas por produto.");
        foreach (string url in urls)
            if (!UrlHttpValida(url))
                ModelState.AddModelError(nameof(model.Links), "Use links completos começando com http:// ou https://.");
        if (!Enum.IsDefined(model.Prioridade))
            ModelState.AddModelError(nameof(model.Prioridade), "Selecione uma prioridade válida.");
        if (!ModelState.IsValid)
        {
            TempData["ErroCompras"] = string.Join(" ", ModelState.Values.SelectMany(value => value.Errors).Select(error => error.ErrorMessage).Where(message => !string.IsNullOrWhiteSpace(message)));
            return RedirectToAction(nameof(Index));
        }

        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();

        CompraFutura compra = new()
        {
            UsuarioId = usuarioId,
            NomeProduto = string.IsNullOrWhiteSpace(model.NomeProduto)
                ? NomeAutomatico(urls[0])
                : model.NomeProduto.Trim(),
            PrecoAlvo = model.PrecoAlvo,
            Prioridade = model.Prioridade,
            CriadaEmUtc = DateTime.UtcNow,
            AtualizadaEmUtc = DateTime.UtcNow,
            Links = urls.Select(CriarLink).ToList()
        };
        context.ComprasFuturas.Add(compra);
        await context.SaveChangesAsync(cancellationToken);
        TempData["SucessoCompras"] = "Produto adicionado. A primeira verificação será feita em segundo plano.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("/ComprasFuturas/Verificar")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Verificar(Guid compraId, Guid linkId, CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();

        bool pertenceAoUsuario = await context.ComprasFuturasLinks
            .AnyAsync(link => link.Id == linkId && link.CompraFuturaId == compraId && link.CompraFutura!.UsuarioId == usuarioId, cancellationToken);
        if (!pertenceAoUsuario)
            return NotFound();

        DateTime? ultimaTentativa = await context.ComprasFuturasLinks
            .Where(link => link.Id == linkId)
            .Select(link => link.VerificadoEmUtc)
            .SingleAsync(cancellationToken);
        if (ultimaTentativa.HasValue && ultimaTentativa.Value > DateTime.UtcNow.AddMinutes(-1))
        {
            TempData["AvisoCompras"] = "Aguarde pelo menos um minuto entre verificações manuais do mesmo link.";
            return RedirectToAction(nameof(Index));
        }

        bool sucesso = await servicoVerificacao.VerificarAsync(linkId, manual: true, cancellationToken);
        TempData[sucesso ? "SucessoCompras" : "ErroCompras"] = sucesso
            ? "Preço verificado."
            : "Não foi possível confirmar o preço. Consulte o estado da oferta.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("/ComprasFuturas/Editar")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Editar(
        Guid id,
        string nomeProduto,
        decimal? precoAlvo,
        PrioridadeCompraFutura prioridade,
        CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();

        CompraFutura? compra = await context.ComprasFuturas
            .SingleOrDefaultAsync(item => item.Id == id && item.UsuarioId == usuarioId, cancellationToken);
        if (compra is null)
            return NotFound();
        if (string.IsNullOrWhiteSpace(nomeProduto) || nomeProduto.Trim().Length > 200 ||
            (precoAlvo.HasValue && (precoAlvo.Value <= 0 || precoAlvo.Value > 100_000_000)) ||
            !Enum.IsDefined(prioridade))
        {
            TempData["ErroCompras"] = "Confira o nome, o preço-alvo e a prioridade.";
            return RedirectToAction(nameof(Index));
        }

        compra.NomeProduto = nomeProduto.Trim();
        compra.PrecoAlvo = precoAlvo;
        compra.Prioridade = prioridade;
        compra.AtualizadaEmUtc = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        TempData["SucessoCompras"] = "Compra futura atualizada.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("/ComprasFuturas/AdicionarLink")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> AdicionarLink(Guid id, string url, CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();
        CompraFutura? compra = await context.ComprasFuturas
            .Include(item => item.Links)
            .SingleOrDefaultAsync(item => item.Id == id && item.UsuarioId == usuarioId, cancellationToken);
        if (compra is null)
            return NotFound();
        string urlNormalizada = url?.Trim() ?? string.Empty;
        if (!UrlHttpValida(urlNormalizada) || compra.Links.Count >= 10 ||
            compra.Links.Any(link => link.Url.Equals(urlNormalizada, StringComparison.OrdinalIgnoreCase)))
        {
            TempData["ErroCompras"] = "O link é inválido, repetido ou o limite de 10 lojas foi atingido.";
            return RedirectToAction(nameof(Index));
        }

        CompraFuturaLink novoLink = CriarLink(urlNormalizada);
        novoLink.CompraFuturaId = compra.Id;
        context.ComprasFuturasLinks.Add(novoLink);
        compra.AtualizadaEmUtc = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        TempData["SucessoCompras"] = "Link de loja adicionado; a verificação será feita em segundo plano.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("/ComprasFuturas/RemoverLink")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RemoverLink(Guid id, Guid linkId, CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();
        CompraFuturaLink? link = await context.ComprasFuturasLinks
            .SingleOrDefaultAsync(item => item.Id == linkId && item.CompraFuturaId == id && item.CompraFutura!.UsuarioId == usuarioId, cancellationToken);
        if (link is null)
            return NotFound();
        context.ComprasFuturasLinks.Remove(link);
        CompraFutura? compra = await context.ComprasFuturas.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (compra is not null)
            compra.AtualizadaEmUtc = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);
        TempData["SucessoCompras"] = "Link removido.";
        return RedirectToAction(nameof(Index));
    }

    [HttpPost("/ComprasFuturas/Status")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> AtualizarStatus(Guid id, StatusCompraFutura status, CancellationToken cancellationToken)
    {
        string? usuarioId = userManager.GetUserId(User);
        if (usuarioId is null)
            return Challenge();
        CompraFutura? compra = await context.ComprasFuturas
            .SingleOrDefaultAsync(item => item.Id == id && item.UsuarioId == usuarioId, cancellationToken);
        if (compra is null)
            return NotFound();
        if (!Enum.IsDefined(status))
        {
            TempData["ErroCompras"] = "Status inválido.";
            return RedirectToAction(nameof(Index));
        }
        compra.Status = status;
        compra.AtualizadaEmUtc = DateTime.UtcNow;
        if (status == StatusCompraFutura.Acompanhando)
        {
            List<CompraFuturaLink> links = await context.ComprasFuturasLinks
                .Where(link => link.CompraFuturaId == id)
                .ToListAsync(cancellationToken);
            foreach (CompraFuturaLink link in links)
                link.ProximaVerificacaoEmUtc = DateTime.UtcNow;
        }
        await context.SaveChangesAsync(cancellationToken);
        TempData["SucessoCompras"] = status switch
        {
            StatusCompraFutura.Comprada => "Compra marcada como comprada.",
            StatusCompraFutura.Cancelada => "Compra cancelada.",
            _ => "Compra voltou a ser acompanhada."
        };
        return RedirectToAction(nameof(Index));
    }

    private static List<string> NormalizarUrls(IEnumerable<string>? links) =>
        (links ?? [])
            .Select(url => url?.Trim() ?? string.Empty)
            .Where(url => !string.IsNullOrWhiteSpace(url))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

    private static bool UrlHttpValida(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out Uri? uri) &&
        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) &&
        string.IsNullOrEmpty(uri.UserInfo) &&
        (uri.Port == 80 || uri.Port == 443) &&
        uri.Host.Length <= 253;

    private static string NomeAutomatico(string url)
    {
        Uri uri = new(url);
        return $"Produto em {uri.IdnHost}"[..Math.Min($"Produto em {uri.IdnHost}".Length, 200)];
    }

    private static CompraFuturaLink CriarLink(string url)
    {
        Uri uri = new(url);
        return new CompraFuturaLink
        {
            Url = url,
            Loja = uri.IdnHost,
            ProximaVerificacaoEmUtc = DateTime.UtcNow
        };
    }
}
