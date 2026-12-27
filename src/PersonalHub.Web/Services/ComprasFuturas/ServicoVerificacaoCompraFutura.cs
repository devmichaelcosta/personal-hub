using Microsoft.EntityFrameworkCore;
using PersonalHub.Domain.Entidades;
using PersonalHub.Domain.Enums;
using PersonalHub.Infrastructure.Data;

namespace PersonalHub.Web.Services.ComprasFuturas;

public sealed class ServicoVerificacaoCompraFutura(
    PersonalHubContext context,
    ILeitorPrecoPagina leitor)
{
    public async Task<bool> VerificarAsync(Guid linkId, bool manual, CancellationToken cancellationToken)
    {
        CompraFuturaLink? link = await context.ComprasFuturasLinks
            .Include(atual => atual.CompraFutura)
            .Include(atual => atual.Historico)
            .SingleOrDefaultAsync(atual => atual.Id == linkId, cancellationToken);
        if (link?.CompraFutura is null || link.CompraFutura.Status != StatusCompraFutura.Acompanhando)
            return false;

        DateTime agora = DateTime.UtcNow;
        if (manual && link.VerificadoEmUtc.HasValue && link.VerificadoEmUtc.Value > agora.AddMinutes(-1))
            return false;

        ResultadoLeituraPreco resultado = await leitor.LerAsync(link.Url, cancellationToken);
        link.VerificadoEmUtc = agora;
        link.ProximaVerificacaoEmUtc = agora.AddDays(1);

        if (resultado.Sucesso && resultado.Preco.HasValue)
        {
            link.PrecoAtual = resultado.Preco.Value;
            link.Disponivel = resultado.Disponivel;
            link.ErroUltimaVerificacao = null;
            CompraFuturaObservacaoPreco observacao = new()
            {
                CompraFuturaLinkId = link.Id,
                Preco = resultado.Preco.Value,
                Disponivel = resultado.Disponivel,
                ObservadoEmUtc = agora
            };
            link.Historico.Add(observacao);
            context.ComprasFuturasHistoricoPrecos.Add(observacao);

            if (link.CompraFutura.NomeProduto.StartsWith("Produto em ", StringComparison.Ordinal) &&
                !string.IsNullOrWhiteSpace(resultado.NomeProduto))
                link.CompraFutura.NomeProduto = resultado.NomeProduto.Trim()[..Math.Min(resultado.NomeProduto.Trim().Length, 200)];
        }
        else
        {
            link.ErroUltimaVerificacao = resultado.Erro ?? "Não foi possível confirmar o preço.";
        }

        link.CompraFutura.AtualizadaEmUtc = agora;
        await context.SaveChangesAsync(cancellationToken);
        return resultado.Sucesso;
    }

    public async Task<int> VerificarPendentesAsync(CancellationToken cancellationToken)
    {
        DateTime agora = DateTime.UtcNow;
        List<Guid> ids = await context.ComprasFuturasLinks
            .AsNoTracking()
            .Where(link => link.CompraFutura != null &&
                link.CompraFutura.Status == StatusCompraFutura.Acompanhando &&
                (link.ProximaVerificacaoEmUtc == null || link.ProximaVerificacaoEmUtc <= agora))
            .OrderBy(link => link.ProximaVerificacaoEmUtc)
            .Select(link => link.Id)
            .Take(50)
            .ToListAsync(cancellationToken);

        int verificados = 0;
        foreach (Guid id in ids)
        {
            cancellationToken.ThrowIfCancellationRequested();
            try
            {
                await VerificarAsync(id, manual: false, cancellationToken);
                verificados++;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch
            {
                // A falha de uma oferta não deve interromper a fila de outras ofertas.
            }
        }
        return verificados;
    }
}
