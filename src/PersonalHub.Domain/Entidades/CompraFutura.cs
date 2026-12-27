using PersonalHub.Domain.Enums;

namespace PersonalHub.Domain.Entidades;

public class CompraFutura
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string UsuarioId { get; set; } = string.Empty;
    public string NomeProduto { get; set; } = string.Empty;
    public decimal? PrecoAlvo { get; set; }
    public PrioridadeCompraFutura Prioridade { get; set; } = PrioridadeCompraFutura.Normal;
    public StatusCompraFutura Status { get; set; } = StatusCompraFutura.Acompanhando;
    public DateTime CriadaEmUtc { get; set; } = DateTime.UtcNow;
    public DateTime AtualizadaEmUtc { get; set; } = DateTime.UtcNow;
    public Usuario? Usuario { get; set; }
    public ICollection<CompraFuturaLink> Links { get; set; } = new List<CompraFuturaLink>();
}
