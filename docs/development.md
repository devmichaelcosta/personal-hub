# Desenvolvimento Local

## Pre-requisitos

- .NET SDK 10.0.405 ou superior, com runtime .NET 10.0.16 ou superior
- SQL Server ou SQL Server Express
- Visual Studio, Rider ou VS Code
- PowerShell

## Restaurar e compilar

```powershell
dotnet restore PersonalHub.sln
dotnet build PersonalHub.sln
```

Se o build falhar com erro de copia de DLL ou PDB, feche a aplicacao em execucao, IIS Express ou a instancia do Visual Studio que esteja segurando arquivos em `bin`.

## Rodar testes

```powershell
dotnet test PersonalHub.sln
```

Os testes de integração SQL podem usar `CHAT_INTEGRATION_TEST_CONNECTION` e `PERSONALHUB_INTEGRATION_TEST_CONNECTION`. Aponte essas variáveis para uma instância de teste descartável com permissão para criar e remover bancos; cada teste cria seu próprio banco temporário e o exclui ao terminar. Nunca use connection string de produção, de desenvolvimento com dados pessoais ou de um banco com falhas de armazenamento.

Para persistir uma conexão de teste sem senha no perfil do usuário do Windows, defina as variáveis de usuário no PowerShell. Elas passam a valer em novos processos:

```powershell
$connection = "Server=<instancia-sql-de-teste>;Database=master;Integrated Security=True;TrustServerCertificate=True;"
[Environment]::SetEnvironmentVariable("CHAT_INTEGRATION_TEST_CONNECTION", $connection, "User")
[Environment]::SetEnvironmentVariable("PERSONALHUB_INTEGRATION_TEST_CONNECTION", $connection, "User")
```

Use somente uma instância descartável dedicada aos testes. Não grave credenciais SQL em variáveis de usuário nem em arquivos versionados.

Exemplo com LocalDB:

```powershell
$connection = "Server=(localdb)\MSSQLLocalDB;Database=master;Integrated Security=True;TrustServerCertificate=True;"
$env:CHAT_INTEGRATION_TEST_CONNECTION = $connection
$env:PERSONALHUB_INTEGRATION_TEST_CONNECTION = $connection
dotnet test PersonalHub.sln
Remove-Item Env:CHAT_INTEGRATION_TEST_CONNECTION, Env:PERSONALHUB_INTEGRATION_TEST_CONNECTION
```

Para validacao rapida depois de compilar:

```powershell
dotnet test PersonalHub.sln --no-restore --no-build
```

## Ciclo de issues e pull requests

1. Mantenha a issue aberta durante a implementacao e a homologacao em `hml`.
2. Feche a issue somente depois de validar seus criterios de aceite e integrar a entrega final em `main`.
3. No PR de promocao para `main`, use um termo de fechamento, como `Closes #123`, `Fixes #123` ou `Resolves #123`. O GitHub fecha a issue quando esse PR e mesclado na branch padrao.
4. Em PRs intermediarios destinados somente a `hml`, apenas referencie a issue; nao use termos de fechamento.
5. Depois do merge em `main`, confirme que a issue foi fechada. Se o fechamento automatico nao ocorrer, feche-a manualmente com um comentario que referencie o PR e a validacao.
6. Se apenas parte dos criterios foi entregue, mantenha a issue aberta ou separe o trabalho restante em outra issue.

Marcar um item como concluido em `docs/backlog.md` nao altera o estado da issue no GitHub.

## Worktrees

Crie todas as worktrees deste projeto sob `C:\dev\worktrees`, em uma subpasta apropriada para o projeto e a tarefa, por exemplo `C:\dev\worktrees\personal-hub-<tarefa>`. Nao crie worktrees novas em outras localizacoes.

## Rodar a aplicacao MVC

```powershell
dotnet run --project src/PersonalHub.Web/PersonalHub.Web.csproj
```

A rota padrao abre em `Conta/Login`.

## Rodar a API

```powershell
dotnet run --project src/PersonalHub.Api/PersonalHub.Api.csproj
```

Em desenvolvimento, Swagger e habilitado pela API.

## Connection string

A chave usada pelo EF Core e:

```text
ConnectionStrings:ContextConnection
```

O MVC e a API ja possuem `UserSecretsId`. Em ambiente `Development`, a configuracao e carregada automaticamente. Configure a conexao local do MVC com:

```powershell
dotnet user-secrets set "ConnectionStrings:ContextConnection" "Server=.\SQLEXPRESS;Database=PersonalHub-dev;Trusted_Connection=True;TrustServerCertificate=true;" --project src/PersonalHub.Web/PersonalHub.Web.csproj
```

Para a API, se necessario, configure o segredo separadamente, pois cada projeto tem seu proprio armazenamento:

```powershell
dotnet user-secrets set "ConnectionStrings:ContextConnection" "Server=.\SQLEXPRESS;Database=PersonalHub-dev;Trusted_Connection=True;TrustServerCertificate=true;" --project src/PersonalHub.Api/PersonalHub.Api.csproj
```

Os bancos copiados ja contem seus usuarios. Para um banco vazio, configure opcionalmente `Development:SeedUser:UserName`, `Name`, `LastName`, `Email` e `Password` via User Secrets. Para conferir as chaves, use `dotnet user-secrets list`; a saida contem valores e nao deve ser compartilhada. Em Staging e Production, configure `ConnectionStrings__ContextConnection` por variavel de ambiente ou provedor de segredos.

Nao versionar senhas reais em `appsettings.*.json`.

## Migrations e banco

As migrations ficam em `src/PersonalHub.Infrastructure/Migrations` e usam o assembly `PersonalHub.Infrastructure`.

Antes de criar migrations:

- Confira se a alteracao de modelo esta intencional.
- Confira qual projeto sera usado como startup.
- Rode testes de dominio quando a mudanca afetar regras de despesas.

Exemplo de comando base:

```powershell
dotnet ef database update --project src/PersonalHub.Infrastructure/PersonalHub.Infrastructure.csproj --startup-project src/PersonalHub.Web/PersonalHub.Web.csproj
```

## Seed

O app MVC chama `GerarDadosDefaultDoApp()` durante a inicializacao. Antes de alterar seed, verifique `src/PersonalHub.Web/Configurations` e `src/PersonalHub.Infrastructure/Data/DespesaContextExtensions.cs`.

## Problemas comuns

- O projeto usa `net10.0`.
- Arquivos em `bin` podem ficar travados pelo Visual Studio ou IIS Express.
- O registro do MediatR na API carrega handlers da camada de aplicacao.
- O build normal deve terminar sem avisos; investigue avisos novos em vez de tratá-los como baseline.

## Operações GitHub com OpenCode

O agente de projeto `github-ops` usa `gh` para operações de issues e pull requests. Ele pode ler os arquivos de instrução e executar comandos GitHub, mas não edita arquivos do projeto nem faz merge. Faça push ou publique um pull request somente quando o usuário pedir.

O launcher opcional mantém dados, configuração, cache e estado do OpenCode em `.opencode-sandbox/`, ignorado pelo Git:

```powershell
.\scripts\opencode-github.ps1 -Prompt "Revise a issue #123 e resuma os critérios de aceite"
.\scripts\opencode-github.ps1 -Prompt "Prepare a descrição do pull request atual" -Model "provider/model"
```

O CLI `gh` deve estar autenticado antes de usar o agente. Não passe tokens no prompt nem os grave no repositório; prefira a sessão autenticada do `gh` ou variáveis de ambiente protegidas.
