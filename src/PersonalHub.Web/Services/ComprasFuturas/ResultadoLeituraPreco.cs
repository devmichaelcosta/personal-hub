namespace PersonalHub.Web.Services.ComprasFuturas;

public sealed record ResultadoLeituraPreco(
    bool Sucesso,
    string? NomeProduto,
    decimal? Preco,
    bool? Disponivel,
    string? Erro);
