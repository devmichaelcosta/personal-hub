using System.Security.Claims;
using PersonalHub.Application.CasosUso.Diagramas;
using PersonalHub.Domain.Entidades;
using PersonalHub.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace PersonalHub.Web.Controllers;

[Authorize]
public class DiagramasController(PersonalHubContext context) : Controller
{
    private const int TamanhoMaximoTitulo = 120;
    private const string DocumentoVazio = "{\"version\":1,\"cells\":[]}";

    [HttpGet]
    public async Task<IActionResult> Index(TipoDiagrama? tipo, CancellationToken cancellationToken)
    {
        string usuarioId = ObterUsuarioId();
        var consulta = context.Diagramas
            .AsNoTracking()
            .Where(diagrama => diagrama.UsuarioId == usuarioId);
        if (tipo is { } filtro && Enum.IsDefined(filtro))
        {
            consulta = consulta.Where(diagrama => diagrama.Tipo == filtro);
            ViewData["FiltroTipo"] = filtro;
        }

        List<Diagrama> diagramas = await consulta
            .OrderByDescending(diagrama => diagrama.AtualizadoEm)
            .ToListAsync(cancellationToken);

        return View(diagramas);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Criar(string? titulo, TipoDiagrama? tipo, CancellationToken cancellationToken)
    {
        string tituloNormalizado = NormalizarTitulo(titulo);
        if (tituloNormalizado.Length == 0)
        {
            TempData["Erro"] = "Informe um nome para o diagrama.";
            return RedirectToAction(nameof(Index));
        }

        if (tipo is not { } tipoEscolhido || !Enum.IsDefined(tipoEscolhido))
        {
            TempData["Erro"] = "Escolha um tipo de diagrama.";
            return RedirectToAction(nameof(Index));
        }

        DateTime agora = DateTime.UtcNow;
        var diagrama = new Diagrama(ObterUsuarioId(), tituloNormalizado, tipoEscolhido, DocumentoVazio, agora);
        context.Diagramas.Add(diagrama);
        await context.SaveChangesAsync(cancellationToken);

        return RedirectToAction(nameof(Editor), new { id = diagrama.Id });
    }

    [HttpGet]
    public async Task<IActionResult> Editor(int id, CancellationToken cancellationToken)
    {
        Diagrama? diagrama = await ObterDiagramaDoUsuario(id, cancellationToken);
        if (diagrama is null)
        {
            return NotFound();
        }

        return View(diagrama);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Salvar(int id, string? titulo, string? dadosJson, CancellationToken cancellationToken)
    {
        Diagrama? diagrama = await ObterDiagramaDoUsuario(id, cancellationToken);
        if (diagrama is null)
        {
            return NotFound();
        }

        string tituloNormalizado = NormalizarTitulo(titulo);
        if (tituloNormalizado.Length == 0)
        {
            return BadRequest(new { erro = "O nome do diagrama é obrigatório." });
        }

        if (!ValidarDocumentoDiagrama.TryNormalize(dadosJson, out string documentoNormalizado, diagrama.Tipo))
        {
            return BadRequest(new { erro = "O conteúdo do diagrama é inválido ou excede o limite permitido." });
        }

        diagrama.Titulo = tituloNormalizado;
        diagrama.DadosJson = documentoNormalizado;
        diagrama.AtualizadoEm = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);

        return Json(new
        {
            titulo = diagrama.Titulo,
            atualizadoEm = diagrama.AtualizadoEm.ToString("O")
        });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Renomear(int id, string? titulo, CancellationToken cancellationToken)
    {
        Diagrama? diagrama = await ObterDiagramaDoUsuario(id, cancellationToken);
        string tituloNormalizado = NormalizarTitulo(titulo);
        if (diagrama is null)
        {
            return NotFound();
        }

        if (tituloNormalizado.Length == 0)
        {
            TempData["Erro"] = "Informe um nome válido para o diagrama.";
            return RedirectToAction(nameof(Index));
        }

        diagrama.Titulo = tituloNormalizado;
        diagrama.AtualizadoEm = DateTime.UtcNow;
        await context.SaveChangesAsync(cancellationToken);

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Excluir(int id, CancellationToken cancellationToken)
    {
        Diagrama? diagrama = await ObterDiagramaDoUsuario(id, cancellationToken);
        if (diagrama is null)
        {
            return NotFound();
        }

        context.Diagramas.Remove(diagrama);
        await context.SaveChangesAsync(cancellationToken);

        return RedirectToAction(nameof(Index));
    }

    private Task<Diagrama?> ObterDiagramaDoUsuario(int id, CancellationToken cancellationToken)
    {
        string usuarioId = ObterUsuarioId();
        return context.Diagramas
            .SingleOrDefaultAsync(diagrama => diagrama.Id == id && diagrama.UsuarioId == usuarioId, cancellationToken);
    }

    private string ObterUsuarioId()
    {
        return User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new InvalidOperationException("Não foi possível identificar o usuário autenticado.");
    }

    private static string NormalizarTitulo(string? titulo)
    {
        string tituloNormalizado = (titulo ?? string.Empty).Trim();
        return tituloNormalizado.Length > TamanhoMaximoTitulo
            ? tituloNormalizado[..TamanhoMaximoTitulo]
            : tituloNormalizado;
    }
}
