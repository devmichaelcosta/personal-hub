using System.ComponentModel.DataAnnotations;

namespace PersonalHub.Domain.Entidades;

public enum TipoDiagrama
{
    [Display(Name = "Atividade UML")]
    AtividadeUml = 0,
    [Display(Name = "Arquitetura de Sistemas")]
    ArquiteturaSistemas = 1
}
