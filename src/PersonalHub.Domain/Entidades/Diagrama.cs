namespace PersonalHub.Domain.Entidades;

public class Diagrama : Entity
{
    protected Diagrama()
    {
    }

    public Diagrama(string usuarioId, string titulo, TipoDiagrama tipo, string dadosJson, DateTime criadoEm)
    {
        UsuarioId = usuarioId;
        Titulo = titulo;
        Tipo = tipo;
        DadosJson = dadosJson;
        CriadoEm = criadoEm;
        AtualizadoEm = criadoEm;
    }

    public string UsuarioId { get; set; } = string.Empty;
    public Usuario Usuario { get; set; } = null!;
    public string Titulo { get; set; } = string.Empty;
    public TipoDiagrama Tipo { get; private set; }
    public string DadosJson { get; set; } = "{\"version\":1,\"cells\":[]}";
    public DateTime CriadoEm { get; set; }
    public DateTime AtualizadoEm { get; set; }
}
