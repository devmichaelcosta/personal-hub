# Ajustes de interação e layout em despesas e dashboard

## Problema e objetivo

O cadastro de despesas com cartão e o dashboard precisam ocupar menos espaço e comunicar melhor as ações e estados. O objetivo é compactar a interface sem alterar as regras financeiras já aplicadas pelo servidor e preservar a leitura nos temas claro e escuro.

## Escopo

- Organizar horizontalmente as opções de tipo na criação de despesa, com quebra responsiva.
- Simplificar a remoção de itens da fatura com um ícone e mostrar o total calculado dos itens.
- Confirmar operações em lote antes de marcar despesas como pagas ou excluí-las.
- Permitir marcar despesas selecionadas como não pagas, também com confirmação.
- Normalizar espaçamento e alinhamento da linha de ações da tabela.
- Corrigir estados visuais dos seletores Usuários, Tags e Mês.
- Corrigir elementos escuros indevidos no tema claro, sem degradar o tema escuro.
- Exibir os indicadores de Despesas, Rendimentos e Saldo em uma linha em telas largas, com respiro externo equilibrado e comportamento responsivo.

## Fora de escopo e premissas

- Não alterar rotas, contratos, autorização, persistência ou regras de rateio e cálculo financeiro.
- O tipo da despesa continua somente leitura na edição, exibindo Cartão quando aplicável; as opções radio pertencem ao formulário de criação.
- O total visual da fatura acompanha os itens no navegador, enquanto o servidor continua sendo a autoridade que calcula o valor persistido.
- Em viewports estreitos os indicadores podem empilhar; a linha única se aplica quando há largura suficiente.
- Os dados existentes e mudanças locais anteriores são preservados.

## Cenários de aceite

### Tipos de despesa

Given que a pessoa abre a modal de criação em uma tela larga<br>
When consulta as opções de tipo<br>
Then Parcelado, Gerar várias, Recorrente mensal e Cartão aparecem lado a lado, com rótulos associados e foco de teclado visível.

Given que a pessoa abre a modal em uma tela estreita<br>
When a largura não comporta todas as opções<br>
Then as opções quebram em linhas sem sobreposição ou rolagem horizontal.

### Itens e total da fatura

Given que o tipo Cartão está selecionado<br>
When itens são adicionados, alterados ou removidos<br>
Then o total apresentado reflete a soma atual dos valores e é recalculado após cada alteração.

Given que há um item de fatura<br>
When a pessoa aciona seu controle de remoção<br>
Then o item é removido e o controle de ícone tem nome acessível para leitor de tela.

### Ações em lote

Given que há despesas selecionadas<br>
When a pessoa escolhe marcá-las como pagas<br>
Then uma confirmação informa a ação e a quantidade; cancelar não envia alterações e confirmar atualiza somente as selecionadas.

Given que há despesas listadas<br>
When a pessoa seleciona linhas individualmente ou usa o controle de seleção do cabeçalho<br>
Then cada checkbox de linha tem nome acessível com o título da despesa e o controle do cabeçalho reflete seleção nenhuma, completa ou parcial.

Given que há despesas selecionadas<br>
When a pessoa escolhe marcá-las como não pagas<br>
Then uma confirmação informa a ação e a quantidade; cancelar não envia alterações e confirmar atualiza somente as selecionadas.

Given que há despesas selecionadas<br>
When a pessoa escolhe excluí-las<br>
Then uma confirmação explica a exclusão e cancelar não remove dados; confirmar executa a exclusão.

Given que a tabela de despesas está visível<br>
When a pessoa consulta as ações para despesas selecionadas<br>
Then os botões exibem os textos exatos “Marcar como pago”, “Marcar como não pago” e “Excluir”, acompanhados pelos ícones correspondentes de confirmar, desfazer e lixeira.

Given que a tabela de despesas está visível<br>
When a pessoa consulta a linha de ações em lote<br>
Then botões e conteúdo ficam alinhados e mantêm espaçamento consistente com as linhas da tabela.

### Seletores e temas

Given que um seletor de Usuários, Tags ou Mês está inativo<br>
When não há ponteiro ou foco sobre ele<br>
Then sua borda não indica foco; ao passar o ponteiro, focar por teclado ou ativar, o contorno de interação aparece de modo consistente.

Given que a aplicação está no tema claro<br>
When a navbar, seletores, indicadores e ações são renderizados em estados normal, hover, focus e active<br>
Then não há fundos, textos ou bordas pretos indevidos e todos os controles continuam legíveis.

Given que a aplicação está no tema escuro<br>
When a mesma interface é renderizada e usada<br>
Then o contraste e os estilos escuros existentes são preservados.

Given que a aplicação está no tema escuro<br>
When a pessoa passa o mouse ou foca o link Personal Hub na navbar<br>
Then o texto do nome permanece branco, sem assumir a cor de destaque verde.

### Indicadores do dashboard

Given que o dashboard está em um viewport largo<br>
When os indicadores são exibidos<br>
Then Despesas, Rendimentos e Saldo ficam em uma linha, com espaçamento superior e inferior equivalente ao lateral.

Given que o dashboard está em um viewport estreito<br>
When os indicadores não cabem em uma linha<br>
Then eles se reorganizam sem overflow, recorte ou perda de conteúdo.

## Riscos e validação

- `site.css` contém várias camadas de regras históricas; os ajustes devem ser específicos e testados contra a cascata final.
- Alterações de estilo precisam ser conferidas visualmente em tema claro e escuro, além de larguras desktop e móvel.
- Validar build e testes pertinentes; revisar `git diff --check` e o diff final.
