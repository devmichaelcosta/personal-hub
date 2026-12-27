namespace PersonalHub.Domain.Entidades;

public class DiagramaAtividade : Entity
{
    protected DiagramaAtividade()
    {
    }

    public DiagramaAtividade(string usuarioId, string titulo, string dadosJson, DateTime criadoEm)
    {
        UsuarioId = usuarioId;
        Titulo = titulo;
        DadosJson = dadosJson;
        CriadoEm = criadoEm;
        AtualizadoEm = criadoEm;
    }

    public string UsuarioId { get; set; } = string.Empty;
    public Usuario Usuario { get; set; } = null!;
    public string Titulo { get; set; } = string.Empty;
    public string DadosJson { get; set; } = "{\"version\":1,\"cells\":[]}";
    public DateTime CriadoEm { get; set; }
    public DateTime AtualizadoEm { get; set; }
}
