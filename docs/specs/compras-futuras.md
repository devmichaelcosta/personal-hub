# Compras futuras

## Objetivo

Registrar produtos que o usuário pretende comprar, comparar os links de lojas fornecidos por ele e acompanhar preços sem criar uma integração específica para cada loja.

## Fluxo

1. Usuário abre **Compras futuras**, cola um link e opcionalmente adiciona outros links da mesma versão do produto.
2. Usuário informa nome (opcional), preço-alvo (opcional) e prioridade.
3. A compra e os links são persistidos no banco associados ao usuário autenticado.
4. O verificador em segundo plano consulta links pendentes; o usuário também pode solicitar uma consulta manual.
5. A página apresenta ofertas por loja, menor valor confirmado, última tentativa, disponibilidade se identificada e histórico.
6. Usuário pode editar nome/alvo/prioridade, adicionar/remover links ou marcar o registro como comprado/cancelado. Registros encerrados podem voltar a ser acompanhados.

## Modelo persistido

- `CompraFutura`: proprietário, nome, preço-alvo, prioridade, estado e timestamps UTC.
- `CompraFuturaLink`: URL, host da loja, preço/disponibilidade atuais, última tentativa, próxima tentativa e erro legível.
- `CompraFuturaObservacaoPreco`: histórico de valor, disponibilidade e instante UTC da leitura.

O preço atual é o último preço confirmado com sucesso. Uma falha posterior não o apaga, mas a interface o identifica como último preço conhecido e mostra a falha e o horário da tentativa.

## Leitura genérica

A leitura prioriza JSON-LD `Product`/`Offer`, metadados de preço e elementos públicos com identificadores de preço. Não executa scripts da loja. Página que exige JavaScript, login, CAPTCHA, seleção de variação ou bloqueia a consulta pode resultar em leitura inconclusiva; nenhum preço é inventado ou tratado como confirmado nesses casos.

Leituras automáticas são agendadas no máximo uma vez por dia por link. A fila consulta links vencidos a cada minuto e processa até 50 por ciclo. Uma ação manual tem intervalo mínimo de um minuto por link. A primeira verificação é elegível imediatamente após o cadastro.

## Segurança

- Operações MVC filtram todos os registros pelo ID do usuário obtido do Identity.
- O leitor aceita somente HTTP/HTTPS sem credenciais embutidas e portas padrão.
- DNS é resolvido antes da conexão; endereços loopback, privados, locais, reservados e link-local são rejeitados tanto no destino inicial quanto nos redirecionamentos. A conexão usa o endereço público resolvido.
- São limitados redirecionamentos (5), tempo de conexão (8 s), tempo total (15 s) e resposta descompactada (2 MB).
- Saídas de páginas externas são tratadas como dados e codificadas pelo Razor.
- O leitor não tenta contornar CAPTCHA, login, bloqueios ou políticas da loja.

## Validação

Os testes unitários cobrem JSON-LD, metadados, elemento de preço, ausência de preço, bloqueio de destinos locais, descompactação de respostas HTTP gzip/deflate/brotli e validação do preço-alvo sob cultura `pt-BR` com o campo preenchido ou vazio. Testes de integração em bancos SQL descartáveis cobrem o fluxo de cadastro, verificação com histórico, edição, inclusão/remoção de links, estados e isolamento entre usuários. O banco local de desenvolvimento usa a migration `ComprasFuturas`; não é necessário armazenar segredos ou URLs de teste no repositório.
