using System.ComponentModel.DataAnnotations;
using PersonalHub.Domain.Enums;

namespace PersonalHub.Web.Models.ViewModels;

public sealed class CadastroCompraFuturaViewModel
{
    [StringLength(200, ErrorMessage = "O nome deve ter no máximo 200 caracteres.")]
    [Display(Name = "Nome do produto")]
    public string? NomeProduto { get; set; }

    [Range(typeof(decimal), "0.01", "100000000", ErrorMessage = "Informe um preço-alvo maior que zero.")]
    [Display(Name = "Preço-alvo")]
    public decimal? PrecoAlvo { get; set; }

    public PrioridadeCompraFutura Prioridade { get; set; } = PrioridadeCompraFutura.Normal;

    [Required(ErrorMessage = "Informe ao menos um link.")]
    public List<string> Links { get; set; } = [];
}

public sealed class ComprasFuturasIndexViewModel
{
    public IReadOnlyList<CompraFuturaItemViewModel> Compras { get; init; } = [];
    public int TotalAcompanhando { get; init; }
    public int TotalPrecoAtingido { get; init; }
}

public sealed class CompraFuturaItemViewModel
{
    public Guid Id { get; init; }
    public string NomeProduto { get; init; } = string.Empty;
    public string Prioridade { get; init; } = string.Empty;
    public string Status { get; init; } = string.Empty;
    public decimal? PrecoAlvo { get; init; }
    public bool PrecoAlvoAtingido { get; init; }
    public IReadOnlyList<CompraFuturaLinkViewModel> Links { get; init; } = [];
}

public sealed class CompraFuturaLinkViewModel
{
    public Guid Id { get; init; }
    public string Url { get; init; } = string.Empty;
    public string Loja { get; init; } = string.Empty;
    public decimal? PrecoAtual { get; init; }
    public bool? Disponivel { get; init; }
    public DateTime? VerificadoEmUtc { get; init; }
    public string? ErroUltimaVerificacao { get; init; }
    public IReadOnlyList<CompraFuturaPrecoViewModel> Historico { get; init; } = [];
}

public sealed class CompraFuturaPrecoViewModel
{
    public decimal Preco { get; init; }
    public DateTime ObservadoEmUtc { get; init; }
}
