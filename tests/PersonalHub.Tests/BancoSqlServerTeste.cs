using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using PersonalHub.Domain.Entidades;
using PersonalHub.Infrastructure.Data;

namespace PersonalHub.Tests;

internal sealed class BancoSqlServerTeste : IAsyncDisposable
{
    private readonly string _nomeBanco;
    private readonly string _connectionStringMaster;
    private bool _bancoCriado;

    private BancoSqlServerTeste(string nomeBanco, string connectionStringMaster, PersonalHubContext context)
    {
        _nomeBanco = nomeBanco;
        _connectionStringMaster = connectionStringMaster;
        Context = context;
        _bancoCriado = true;
    }

    public PersonalHubContext Context { get; }

    public string ConnectionString =>
        new SqlConnectionStringBuilder(_connectionStringMaster) { InitialCatalog = _nomeBanco }.ConnectionString;

    public static async Task<BancoSqlServerTeste> CriarAsync(string? connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
            throw new InvalidOperationException("Informe uma connection string para o banco de integração SQL Server.");

        SqlConnectionStringBuilder origem = new(connectionString)
        {
            Encrypt = false,
            TrustServerCertificate = true
        };
        string nomeBanco = $"PersonalHubIntegrationTest_{Guid.NewGuid():N}";
        SqlConnectionStringBuilder master = new(origem.ConnectionString) { InitialCatalog = "master" };
        await using (SqlConnection conexao = new(master.ConnectionString))
        {
            await conexao.OpenAsync();
            await using SqlCommand comando = conexao.CreateCommand();
            comando.CommandText = $"CREATE DATABASE [{nomeBanco}]";
            await comando.ExecuteNonQueryAsync();
        }

        SqlConnectionStringBuilder destino = new(origem.ConnectionString) { InitialCatalog = nomeBanco };
        IConfiguration configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:ContextConnection"] = destino.ConnectionString
            })
            .Build();
        PersonalHubContext context = new(configuration);
        BancoSqlServerTeste banco = new(nomeBanco, master.ConnectionString, context);
        try
        {
            await context.Database.MigrateAsync();
            return banco;
        }
        catch
        {
            await banco.DisposeAsync();
            throw;
        }
    }

    public async Task<Usuario> CriarUsuarioAsync(string identificador, string prefixo = "chat-it")
    {
        string nomeUsuario = $"{prefixo}-{identificador}-{Guid.NewGuid():N}";
        string email = $"{nomeUsuario}@integration.test";
        Usuario usuario = new(nomeUsuario, "Chat", identificador, email)
        {
            NormalizedUserName = nomeUsuario.ToUpperInvariant(),
            NormalizedEmail = email.ToUpperInvariant(),
            EmailConfirmed = true
        };
        Context.Users.Add(usuario);
        await Context.SaveChangesAsync();
        return usuario;
    }

    public async ValueTask DisposeAsync()
    {
        await Context.DisposeAsync();
        if (!_bancoCriado)
            return;

        await using SqlConnection conexao = new(_connectionStringMaster);
        await conexao.OpenAsync();
        await using SqlCommand comando = conexao.CreateCommand();
        comando.CommandText = $"ALTER DATABASE [{_nomeBanco}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{_nomeBanco}]";
        await comando.ExecuteNonQueryAsync();
        _bancoCriado = false;
    }
}
