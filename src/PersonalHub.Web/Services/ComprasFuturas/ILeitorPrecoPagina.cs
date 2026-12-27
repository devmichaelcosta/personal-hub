namespace PersonalHub.Web.Services.ComprasFuturas;

public interface ILeitorPrecoPagina
{
    Task<ResultadoLeituraPreco> LerAsync(string url, CancellationToken cancellationToken);
}
