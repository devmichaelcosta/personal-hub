export const VERSAO_DOCUMENTO = 1;

export const TIPOS_NOS = Object.freeze({
    INICIO: "initial",
    ACAO: "action",
    DECISAO: "decision",
    FIM: "final",
    FAIXA: "lane"
});

const TAMANHOS_PADRAO = Object.freeze({
    initial: { width: 48, height: 48 },
    action: { width: 164, height: 72 },
    decision: { width: 112, height: 88 },
    final: { width: 48, height: 48 },
    lane: { width: 390, height: 220 }
});

const ROTULOS_PADRAO = Object.freeze({
    action: "Nova ação",
    decision: "Decisão",
    lane: "Responsável"
});

export function criarDocumento(dadosJson) {
    if (!dadosJson) {
        return { version: VERSAO_DOCUMENTO, cells: [] };
    }

    try {
        const documento = JSON.parse(dadosJson);
        if (documento?.version !== VERSAO_DOCUMENTO || !Array.isArray(documento.cells)) {
            return { version: VERSAO_DOCUMENTO, cells: [] };
        }

        return {
            version: VERSAO_DOCUMENTO,
            cells: documento.cells.map(normalizarCelula)
        };
    } catch {
        return { version: VERSAO_DOCUMENTO, cells: [] };
    }
}

export function serializarDocumento(documento) {
    return JSON.stringify({
        version: VERSAO_DOCUMENTO,
        cells: documento.cells.map(clonarCelula)
    });
}

export function criarNo(tipo, x, y, paleta, opcoes = {}) {
    const tamanho = TAMANHOS_PADRAO[tipo];
    if (!tamanho) {
        throw new Error(`Tipo de elemento desconhecido: ${tipo}`);
    }

    const corDeFundo = tipo === "initial"
        ? paleta.borda
        : (tipo === "lane" ? paleta.faixa : paleta.fundo);
    return {
        id: opcoes.id ?? criarIdentificador(),
        type: tipo,
        x,
        y,
        width: opcoes.width ?? tamanho.width,
        height: opcoes.height ?? tamanho.height,
        label: opcoes.label ?? ROTULOS_PADRAO[tipo] ?? "",
        usesDefaultColors: opcoes.usesDefaultColors ?? true,
        usesDefaultFill: opcoes.usesDefaultFill ?? true,
        usesDefaultStroke: opcoes.usesDefaultStroke ?? true,
        usesDefaultLabelColor: opcoes.usesDefaultLabelColor ?? true,
        fill: opcoes.fill ?? corDeFundo,
        stroke: opcoes.stroke ?? paleta.borda,
        labelColor: opcoes.labelColor ?? paleta.texto
    };
}

export function criarFluxo(sourceId, targetId, paleta, opcoes = {}) {
    if (sourceId === targetId) {
        throw new Error("Um fluxo não pode conectar um elemento a ele mesmo.");
    }

    return {
        id: opcoes.id ?? criarIdentificador(),
        type: "flow",
        sourceId,
        targetId,
        label: opcoes.label ?? "",
        usesDefaultColors: opcoes.usesDefaultColors ?? true,
        usesDefaultStroke: opcoes.usesDefaultStroke ?? true,
        usesDefaultLabelColor: opcoes.usesDefaultLabelColor ?? true,
        stroke: opcoes.stroke ?? paleta.fluxo,
        labelColor: opcoes.labelColor ?? paleta.texto,
        vertices: (opcoes.vertices ?? []).map((ponto) => ({ x: ponto.x, y: ponto.y }))
    };
}

export function clonarDocumento(documento) {
    return {
        version: VERSAO_DOCUMENTO,
        cells: documento.cells.map(clonarCelula)
    };
}

export function validarDocumento(documento) {
    if (documento?.version !== VERSAO_DOCUMENTO || !Array.isArray(documento.cells)) {
        return false;
    }

    const ids = new Set();
    const nos = new Map();

    for (const celula of documento.cells) {
        if (!celula || typeof celula.id !== "string" || ids.has(celula.id)) {
            return false;
        }
        ids.add(celula.id);

        if (celula.type === "flow") {
            continue;
        }
        if (!Object.hasOwn(TAMANHOS_PADRAO, celula.type)) {
            return false;
        }
        nos.set(celula.id, celula);
    }

    return documento.cells.every((celula) => {
        if (celula.type !== "flow") {
            return true;
        }

        const origem = nos.get(celula.sourceId);
        const destino = nos.get(celula.targetId);
        return Boolean(origem && destino &&
            origem.id !== destino.id &&
            origem.type !== "lane" &&
            destino.type !== "lane");
    });
}

export class ModeloDiagrama {
    #documento;
    #ouvintes = new Set();

    constructor(documento = criarDocumento()) {
        this.#documento = clonarDocumento(documento);
    }

    get documento() {
        return clonarDocumento(this.#documento);
    }

    get celulas() {
        return this.#documento.cells.map(clonarCelula);
    }

    obter(id) {
        const celula = this.#documento.cells.find((item) => item.id === id);
        return celula ? clonarCelula(celula) : null;
    }

    assinar(ouvinte) {
        this.#ouvintes.add(ouvinte);
        return () => this.#ouvintes.delete(ouvinte);
    }

    adicionar(celula) {
        if (this.obter(celula.id)) {
            throw new Error(`Já existe um elemento com o identificador ${celula.id}.`);
        }
        this.#documento.cells.push(clonarCelula(celula));
        this.#notificar("adicionar", celula.id);
    }

    conectar(origemId, destinoId, paleta) {
        const origem = this.obter(origemId);
        const destino = this.obter(destinoId);
        if (!origem || !destino || origemId === destinoId ||
            origem.type === "lane" || destino.type === "lane" ||
            origem.type === "flow" || destino.type === "flow") {
            return null;
        }

        const fluxo = criarFluxo(origemId, destinoId, paleta);
        this.adicionar(fluxo);
        return fluxo;
    }

    atualizar(id, alteracoes) {
        const celula = this.#documento.cells.find((item) => item.id === id);
        if (!celula) {
            return false;
        }
        Object.assign(celula, alteracoes);
        this.#notificar("atualizar", id);
        return true;
    }

    mover(id, x, y) {
        const celula = this.obter(id);
        if (!celula || celula.type === "flow") {
            return false;
        }
        return this.atualizar(id, { x, y });
    }

    moverFluxo(id, vertices) {
        const celula = this.obter(id);
        if (!celula || celula.type !== "flow") {
            return false;
        }
        return this.atualizar(id, {
            vertices: vertices.map((ponto) => ({ x: ponto.x, y: ponto.y }))
        });
    }

    remover(id) {
        const celula = this.obter(id);
        if (!celula) {
            return false;
        }

        this.#documento.cells = this.#documento.cells.filter((item) =>
            item.id !== id && item.sourceId !== id && item.targetId !== id);
        this.#notificar("remover", id);
        return true;
    }

    substituir(documento) {
        if (!validarDocumento(documento)) {
            throw new Error("O documento do diagrama contém elementos ou conexões inválidos.");
        }
        this.#documento = clonarDocumento(documento);
        this.#notificar("substituir", null);
    }

    #notificar(tipo, id) {
        for (const ouvinte of this.#ouvintes) {
            ouvinte({ tipo, id, documento: this.documento });
        }
    }
}

function clonarCelula(celula) {
    return {
        ...celula,
        ...(Array.isArray(celula.vertices)
            ? { vertices: celula.vertices.map((ponto) => ({ x: ponto.x, y: ponto.y })) }
            : {})
    };
}

function normalizarCelula(celula) {
    const copia = clonarCelula(celula);
    if (typeof copia.usesDefaultColors !== "boolean") {
        copia.usesDefaultColors = copia.type === "flow"
            ? copia.stroke === "#00d98b" || copia.stroke === "#687c73" || copia.stroke === "#000000"
            : copia.fill === "#102019" || copia.fill === "#00d98b" ||
                (copia.type === "lane" && (copia.fill === "#173329" || copia.fill === "#18352a"));
    }
    return copia;
}

function criarIdentificador() {
    return globalThis.crypto?.randomUUID?.() ??
        `celula-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
