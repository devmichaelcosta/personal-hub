export const TIPO_ATIVIDADE = "AtividadeUml";
export const TIPO_ARQUITETURA = "ArquiteturaSistemas";

const ELEMENTOS_COMUNS = Object.freeze({
    text: {
        nome: "Texto",
        largura: 180,
        altura: 48,
        rotulo: "Texto",
        icone: "M4 5h16M12 5v14M8 19h8"
    },
    line: {
        nome: "Linha separadora",
        largura: 220,
        altura: 24,
        rotulo: "",
        icone: "M3 12h18"
    }
});

// Os identificadores de tipo de nó fazem parte do documento persistido.
export const TIPOS_DIAGRAMA = Object.freeze({
    [TIPO_ATIVIDADE]: {
        exemploConexao: "[sim]",
        nos: {
            ...ELEMENTOS_COMUNS,
            initial: {
                nome: "Início", largura: 48, altura: 48, rotulo: "", solido: true,
                icone: "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16Z"
            },
            action: {
                nome: "Ação", largura: 164, altura: 72, rotulo: "Nova ação",
                icone: "M6 6h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Z"
            },
            decision: {
                nome: "Decisão", largura: 112, altura: 88,
                icone: "m12 3 9 9-9 9-9-9Z"
            },
            final: {
                nome: "Fim", largura: 48, altura: 48, rotulo: "",
                icone: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 1 0 0-8Z"
            },
            lane: {
                nome: "Raia", largura: 390, altura: 220, rotulo: "Responsável",
                icone: "M3 4h18v16H3Z"
            }
        }
    },
    [TIPO_ARQUITETURA]: {
        exemploConexao: "HTTPS",
        nos: {
            ...ELEMENTOS_COMUNS,
            client: {
                nome: "Cliente", largura: 148, altura: 88,
                icone: "M3 4h18v12H3Zm5 16h8m-4-4v4"
            },
            service: {
                nome: "Serviço / API", largura: 164, altura: 88,
                icone: "m8 7-5 5 5 5m8-10 5 5-5 5m-2-12-4 14"
            },
            database: {
                nome: "Banco de dados", largura: 156, altura: 96,
                icone: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0Zm0 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0"
            },
            cache: {
                nome: "Cache", largura: 136, altura: 88,
                icone: "m13 2-9 12h7l-1 8 10-12h-7Z"
            },
            queue: {
                nome: "Fila / Tópico", largura: 156, altura: 88,
                icone: "M3 6h18v12H3Zm6 0v12m6-12v12"
            },
            external: {
                nome: "Sistema externo", largura: 164, altura: 88,
                icone: "M14 4h6v6m0-6-8 8m0-7H4v15h15v-8"
            },
            group: {
                nome: "Área de agrupamento", largura: 420, altura: 260,
                icone: "M3 4h18v16H3Z"
            }
        }
    }
});

export function ehAgrupador(tipoNo) {
    return tipoNo === "lane" || tipoNo === "group";
}

export function ehNoCircular(tipoNo) {
    return tipoNo === "initial" || tipoNo === "final";
}

export function ehConectavel(tipoNo) {
    return !ehAgrupador(tipoNo) && tipoNo !== "text" && tipoNo !== "line";
}
