namespace PersonalHub.Domain.Entidades;

public class ItemFaturaCartao : Entity
{
    public int DespesaId { get; set; }
    public Despesa Despesa { get; set; } = null!;
    public string Titulo { get; set; } = string.Empty;
    public decimal Valor { get; set; }
    public string UsuarioId { get; set; } = string.Empty;
    public Usuario Usuario { get; set; } = null!;
}
