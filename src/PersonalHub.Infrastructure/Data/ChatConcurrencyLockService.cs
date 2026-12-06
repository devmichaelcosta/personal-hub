using PersonalHub.Domain.Entidades;
using Microsoft.EntityFrameworkCore;

namespace PersonalHub.Infrastructure.Data;

public interface IChatConcurrencyLockService
{
    Task BloquearConversaAsync(int conversaId, CancellationToken cancellationToken);
    Task<ChatMensagem?> BloquearMensagemAsync(int conversaId, int mensagemId, CancellationToken cancellationToken);
    Task<Despesa?> BloquearDespesaAsync(int despesaId, CancellationToken cancellationToken);
    Task<List<Parcela>> BloquearParcelasAsync(int despesaId, CancellationToken cancellationToken);
    Task<List<OcorrenciaDespesaRecorrente>> BloquearOcorrenciasAsync(int despesaId, CancellationToken cancellationToken);
    Task BloquearRecursosAsync(IEnumerable<string> recursos, CancellationToken cancellationToken);
}

public sealed class ChatConcurrencyLockService : IChatConcurrencyLockService
{
    private readonly PersonalHubContext _context;

    public ChatConcurrencyLockService(PersonalHubContext context)
    {
        _context = context;
    }

    public async Task BloquearConversaAsync(int conversaId, CancellationToken cancellationToken)
    {
        await _context.ChatConversas
            .FromSqlInterpolated($"SELECT * FROM ChatConversas WITH (UPDLOCK, HOLDLOCK) WHERE Id = {conversaId}")
            .SingleAsync(cancellationToken);
    }

    public async Task<ChatMensagem?> BloquearMensagemAsync(
        int conversaId,
        int mensagemId,
        CancellationToken cancellationToken)
    {
        bool pertenceAConversa = await _context.ChatMensagens
            .AsNoTracking()
            .AnyAsync(mensagem => mensagem.Id == mensagemId && mensagem.ConversaId == conversaId, cancellationToken);
        if (!pertenceAConversa)
            return null;

        return await _context.ChatMensagens
            .FromSqlInterpolated($"SELECT * FROM ChatMensagens WITH (UPDLOCK, HOLDLOCK) WHERE Id = {mensagemId} AND ConversaId = {conversaId}")
            .SingleOrDefaultAsync(cancellationToken);
    }

    public Task<Despesa?> BloquearDespesaAsync(int despesaId, CancellationToken cancellationToken) =>
        _context.Despesas
            .FromSqlInterpolated($"SELECT * FROM Despesas WITH (UPDLOCK, HOLDLOCK) WHERE Id = {despesaId}")
            .SingleOrDefaultAsync(cancellationToken);

    public Task<List<Parcela>> BloquearParcelasAsync(int despesaId, CancellationToken cancellationToken) =>
        _context.Parcelas
            .FromSqlInterpolated($"SELECT * FROM Parcelas WITH (UPDLOCK, HOLDLOCK) WHERE DespesaId = {despesaId}")
            .ToListAsync(cancellationToken);

    public Task<List<OcorrenciaDespesaRecorrente>> BloquearOcorrenciasAsync(
        int despesaId,
        CancellationToken cancellationToken) =>
        _context.OcorrenciasDespesasRecorrentes
            .FromSqlInterpolated($"SELECT * FROM OcorrenciasDespesasRecorrentes WITH (UPDLOCK, HOLDLOCK) WHERE DespesaId = {despesaId}")
            .ToListAsync(cancellationToken);

    public async Task BloquearRecursosAsync(IEnumerable<string> recursos, CancellationToken cancellationToken)
    {
        foreach (string recurso in recursos)
        {
            await _context.Database.ExecuteSqlInterpolatedAsync(
                $"DECLARE @resultado int; EXEC @resultado = sp_getapplock @Resource = {recurso}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000; IF @resultado < 0 THROW 51001, 'Could not acquire chat expense duplicate lock.', 1;",
                cancellationToken);
        }
    }
}
