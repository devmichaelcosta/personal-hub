# ADR 0002: Diagramas De Arquitetura De Sistemas

## Status

Aceito.

## Contexto

O editor de diagramas existente persistia somente diagramas de atividade UML. A expansão para modelagem de sistemas precisa suportar componentes de arquitetura, áreas visuais de agrupamento, texto e linhas separadoras, mantendo compatibilidade com os documentos UML já gravados.

## Decisão

- Representar o tipo do diagrama como dado persistido, com `AtividadeUml` como tipo legado e `ArquiteturaSistemas` como novo tipo.
- Manter a edição em SVG e JavaScript nativos, sem biblioteca de diagramas de terceiros.
- Validar no servidor os tipos de elemento e os estilos/geometrias persistidos; elementos de texto e linhas separadoras não participam de conexões.
- Tratar agrupadores como elementos visuais independentes: redimensioná-los não move nem redimensiona elementos internos.
- Persistir estilos de texto, espessura e rotação das linhas no documento JSON.

## Consequências

- A tabela de diagramas armazena o tipo, com migração compatível para dados existentes.
- Novas famílias de elementos precisam ser aceitas tanto pela validação do servidor quanto pelo editor.
- A versão atual não modela hierarquia de contenção nem padrões arquiteturais prontos; os agrupadores são visuais e os componentes são posicionados individualmente.
