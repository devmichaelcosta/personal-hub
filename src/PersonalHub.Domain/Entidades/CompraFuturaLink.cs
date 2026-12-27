namespace PersonalHub.Domain.Entidades;

public class CompraFuturaLink
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid CompraFuturaId { get; set; }
    public string Url { get; set; } = string.Empty;
    public string Loja { get; set; } = string.Empty;
    public decimal? PrecoAtual { get; set; }
    public bool? Disponivel { get; set; }
    public DateTime? VerificadoEmUtc { get; set; }
    public DateTime? ProximaVerificacaoEmUtc { get; set; }
    public string? ErroUltimaVerificacao { get; set; }
    public CompraFutura? CompraFutura { get; set; }
    public ICollection<CompraFuturaObservacaoPreco> Historico { get; set; } = new List<CompraFuturaObservacaoPreco>();
}
