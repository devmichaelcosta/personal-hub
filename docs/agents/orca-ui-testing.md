# Testes de interface com Orca

Use este roteiro para validar a aplicação no navegador integrado do Orca e diagnosticar falhas de navegação.

## Roteiro

1. No diretório do projeto, consulte `orca status --json` e `orca tab list --json`.
2. Antes de conduzir uma página, carregue a orientação atual da CLI Orca disponível na sessão.
3. Confira `src/PersonalHub.Web/Properties/launchSettings.json` para identificar o perfil e a URL. Não presuma portas ou perfis se o arquivo divergir.
4. Inicie a aplicação com `dotnet run --project src/PersonalHub.Web --launch-profile "Self Hosting"`; use `--no-build` somente quando os binários estiverem atualizados.
5. Aguarde o log indicar que o servidor está escutando. Em `orca tab list --json`, reutilize o `browserPageId` de uma aba do projeto ou abra uma com `orca tab create --url <url> --json`.
6. Navegue com `orca goto --page <browserPageId> --url <url> --json`. Para mudanças visuais, valide tema claro/escuro, responsividade, foco, console e rede.

## Acesso ao runtime

`.codex/rules/orca-ui.rules` contém uma allowlist de comandos de navegação e inspeção do Orca para Codex. Use-a somente em um checkout confiável e não amplie permissões globais nem regras para outros projetos.

Execute cada ação como um comando Orca direto, por exemplo `orca goto --page <id> --url <url> --json`. Regras de prefixo comparam tokens do comando; um wrapper PowerShell pode transformar toda a linha em um único argumento e impedir a correspondência dinâmica.

`runtime_access_denied` ou `EPERM` indica bloqueio de acesso ao runtime. Não desative nem amplie o sandbox para contorná-lo; reporte o bloqueio e só use uma alternativa fora do sandbox se a sessão e o usuário a autorizarem explicitamente. `ERR_CONNECTION_REFUSED` significa que não há servidor respondendo naquela URL: confirme o perfil e inicie a aplicação antes de tentar novamente.

Use a CLI do Orca para as ações de navegação. O controle CUA/native pipe é um canal separado e não é necessário quando a CLI do navegador está disponível.
