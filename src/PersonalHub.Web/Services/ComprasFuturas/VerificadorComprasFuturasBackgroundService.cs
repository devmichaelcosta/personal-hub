namespace PersonalHub.Web.Services.ComprasFuturas;

public sealed class VerificadorComprasFuturasBackgroundService(
    IServiceScopeFactory scopeFactory,
    ILogger<VerificadorComprasFuturasBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using PeriodicTimer timer = new(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                await using AsyncServiceScope scope = scopeFactory.CreateAsyncScope();
                ServicoVerificacaoCompraFutura servico = scope.ServiceProvider.GetRequiredService<ServicoVerificacaoCompraFutura>();
                int verificados = await servico.VerificarPendentesAsync(stoppingToken);
                if (verificados > 0)
                    logger.LogInformation("Verificação automática concluída para {Quantidade} links de compras futuras.", verificados);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Falha ao executar a verificação automática de compras futuras.");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
