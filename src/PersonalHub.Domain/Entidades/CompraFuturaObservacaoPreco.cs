namespace PersonalHub.Domain.Entidades;

public class CompraFuturaObservacaoPreco
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CompraFuturaLinkId { get; set; }
    public decimal Preco { get; set; }
    public bool? Disponivel { get; set; }
    public DateTime ObservadoEmUtc { get; set; } = DateTime.UtcNow;
    public CompraFuturaLink? CompraFuturaLink { get; set; }
}
