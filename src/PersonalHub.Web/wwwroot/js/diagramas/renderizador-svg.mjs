import { ehAgrupador, ehNoCircular, ehConectavel } from "./tipos-diagrama.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";

export function criarIconeNo(tipo, definicao) {
    const icone = criarSvg("svg", {
        class: "diagram-tool-symbol",
        viewBox: "0 0 24 24",
        "aria-hidden": "true"
    });
    icone.append(criarSvg("path", {
        d: definicao.icone,
        fill: definicao.solido ? "currentColor" : "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linejoin": "round",
        ...(ehAgrupador(tipo) ? { "stroke-dasharray": "3 2" } : {})
    }));
    return icone;
}

export class RenderizadorSvg {
    #canvas;
    #svg;
    #viewport;
    #camadaFaixas;
    #camadaFluxos;
    #camadaNos;
    #largura = 0;
    #altura = 0;

    constructor(canvas) {
        this.#canvas = canvas;
        this.#svg = criarSvg("svg", {
            class: "diagram-svg",
            role: "img",
            "aria-label": "Diagrama"
        });
        this.#svg.setAttribute("width", "100%");
        this.#svg.setAttribute("height", "100%");
        this.#canvas.replaceChildren(this.#svg);

        const definicoes = criarSvg("defs");
        const padrao = criarSvg("pattern", {
            id: "diagram-grid",
            width: "16",
            height: "16",
            patternUnits: "userSpaceOnUse"
        });
        padrao.append(criarSvg("circle", {
            cx: "1",
            cy: "1",
            r: "0.7",
            class: "diagram-grid-dot"
        }));
        definicoes.append(padrao);
        this.#svg.append(definicoes);

        this.#svg.append(criarSvg("rect", {
            class: "diagram-grid-background",
            x: "0",
            y: "0",
            width: "100%",
            height: "100%",
            fill: "url(#diagram-grid)"
        }));

        this.#viewport = criarSvg("g", { class: "diagram-viewport" });
        this.#camadaFaixas = criarSvg("g", { class: "diagram-lanes" });
        this.#camadaFluxos = criarSvg("g", { class: "diagram-flows" });
        this.#camadaNos = criarSvg("g", { class: "diagram-nodes" });
        this.#viewport.append(this.#camadaFaixas, this.#camadaFluxos, this.#camadaNos);
        this.#svg.append(this.#viewport);
    }

    get elementoSvg() {
        return this.#svg;
    }

    dimensoes(largura, altura) {
        this.#largura = largura;
        this.#altura = altura;
        this.#svg.setAttribute("viewBox", `0 0 ${largura} ${altura}`);
    }

    renderizar(modelo, estado) {
        this.#viewport.setAttribute(
            "transform",
            `translate(${estado.x} ${estado.y}) scale(${estado.escala})`
        );
        this.#camadaFluxos.replaceChildren();
        this.#camadaFaixas.replaceChildren();
        this.#camadaNos.replaceChildren();

        const celulas = modelo.celulas;
        const porId = new Map(celulas.map((celula) => [celula.id, celula]));
        celulas.filter((celula) => celula.type === "flow")
            .forEach((fluxo) => this.#camadaFluxos.append(
                criarFluxoSvg(fluxo, porId, estado.selecionadoId, estado.paleta)
            ));
        if (estado.conexao) {
            this.#camadaFluxos.append(criarSvg("path", {
                d: `M ${estado.conexao.origem.x} ${estado.conexao.origem.y} L ${estado.conexao.destino.x} ${estado.conexao.destino.y}`,
                class: "diagram-connection-preview"
            }));
        }

        celulas.filter((celula) => ehAgrupador(celula.type)).forEach((faixa) =>
            this.#camadaFaixas.append(criarNoSvg(faixa, estado)));
        celulas.filter((celula) => !ehAgrupador(celula.type) && celula.type !== "flow").forEach((no) =>
            this.#camadaNos.append(criarNoSvg(no, estado)));
    }

    pontoDoCanvas(evento) {
        const retangulo = this.#svg.getBoundingClientRect();
        return {
            x: (evento.clientX - retangulo.left) * (this.#largura / retangulo.width),
            y: (evento.clientY - retangulo.top) * (this.#altura / retangulo.height)
        };
    }

    pontoDoDiagrama(evento, estado) {
        const ponto = this.pontoDoCanvas(evento);
        return {
            x: (ponto.x - estado.x) / estado.escala,
            y: (ponto.y - estado.y) / estado.escala
        };
    }

    ajustarTamanho() {
        const retangulo = this.#canvas.getBoundingClientRect();
        this.dimensoes(Math.max(retangulo.width, 1), Math.max(retangulo.height, 1));
    }

    enquadrar(celulas, estado) {
        const nos = celulas.filter((celula) => celula.type !== "flow");
        if (nos.length === 0) {
            return { ...estado, x: 0, y: 0, escala: 1 };
        }

        const limites = nos.reduce((resultado, no) => ({
            esquerda: Math.min(resultado.esquerda, no.x),
            topo: Math.min(resultado.topo, no.y),
            direita: Math.max(resultado.direita, no.x + no.width),
            baixo: Math.max(resultado.baixo, no.y + no.height)
        }), {
            esquerda: Infinity,
            topo: Infinity,
            direita: -Infinity,
            baixo: -Infinity
        });

        const margem = 48;
        const escala = Math.max(0.35, Math.min(1, (this.#largura - margem * 2) /
            Math.max(limites.direita - limites.esquerda, 1),
        (this.#altura - margem * 2) / Math.max(limites.baixo - limites.topo, 1)));
        return {
            ...estado,
            escala,
            x: (this.#largura - (limites.direita - limites.esquerda) * escala) / 2 -
                limites.esquerda * escala,
            y: (this.#altura - (limites.baixo - limites.topo) * escala) / 2 -
                limites.topo * escala
        };
    }
}

function criarNoSvg(no, estado) {
    const agrupador = ehAgrupador(no.type);
    const transformacao = no.type === "line"
        ? `translate(${no.x} ${no.y}) rotate(${no.rotation ?? 0} ${no.width / 2} ${no.height / 2})`
        : `translate(${no.x} ${no.y})`;
    const grupo = criarSvg("g", {
        class: `diagram-node diagram-node-${no.type}${no.id === estado.selecionadoId ? " is-selected" : ""}`,
        transform: transformacao,
        "data-cell-id": no.id,
        tabindex: no.id === estado.selecionadoId ? "0" : "-1"
    });
    const padrao = estado.paleta;
    const corBorda = (no.usesDefaultStroke ?? no.usesDefaultColors) ? padrao.borda : no.stroke;
    const corFundo = (no.usesDefaultFill ?? no.usesDefaultColors)
        ? (agrupador ? padrao.faixa : padrao.fundo)
        : no.fill;
    const corTexto = no.usesDefaultLabelColor === false ? no.labelColor : padrao.texto;

    if (no.type === "line") {
        grupo.append(criarSvg("rect", {
            x: "0",
            y: "0",
            width: String(no.width),
            height: String(no.height),
            fill: "transparent",
            stroke: "transparent"
        }));
        grupo.append(criarSvg("line", {
            x1: "0",
            y1: String(no.height / 2),
            x2: String(no.width),
            y2: String(no.height / 2),
            stroke: corBorda,
            "stroke-width": String(no.strokeWidth ?? 2),
            "stroke-linecap": "round",
            class: "diagram-separator-line"
        }));
    } else if (no.type === "text") {
        grupo.append(criarSvg("rect", {
            x: "0",
            y: "0",
            width: String(no.width),
            height: String(no.height),
            fill: "transparent",
            stroke: "transparent"
        }));
    } else if (no.type === "initial") {
        grupo.append(criarSvg("circle", {
            cx: String(no.width / 2), cy: String(no.height / 2), r: String(raioNoCircular(no)),
            fill: corBorda, stroke: corBorda, "stroke-width": "2"
        }));
        grupo.append(criarSvg("circle", {
            cx: String(no.width / 2), cy: String(no.height / 2), r: "7",
            fill: padrao.inicio
        }));
    } else if (no.type === "final") {
        grupo.append(criarSvg("circle", {
            cx: String(no.width / 2), cy: String(no.height / 2), r: String(raioNoCircular(no)),
            fill: no.usesDefaultColors ? "transparent" : corFundo,
            stroke: corBorda, "stroke-width": "4"
        }));
        grupo.append(criarSvg("circle", {
            cx: String(no.width / 2), cy: String(no.height / 2), r: String(Math.min(12, raioNoCircular(no) * 0.6)),
            fill: corBorda
        }));
    } else if (no.type === "decision") {
        grupo.append(criarSvg("polygon", {
            points: `${no.width / 2},1 ${no.width - 1},${no.height / 2} ${no.width / 2},${no.height - 1} 1,${no.height / 2}`,
            fill: corFundo, stroke: corBorda, "stroke-width": "2"
        }));
    } else {
        grupo.append(criarSvg("rect", {
            x: "1", y: "1", width: String(no.width - 2), height: String(no.height - 2),
            rx: agrupador ? "10" : "16",
            fill: corFundo,
            stroke: corBorda,
            "stroke-width": "2",
            ...(agrupador ? { "stroke-dasharray": "7 5" } : {})
        }));
    }

    const icone = !agrupador && no.height >= 68 ? estado.nosArquitetura?.[no.type]?.icone : null;
    if (icone) {
        grupo.append(criarSvg("path", {
            d: icone,
            transform: `translate(${no.width / 2 - 12} 10)`,
            fill: "none",
            stroke: corBorda,
            "stroke-width": "1.6",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "pointer-events": "none"
        }));
    }

    if (!ehNoCircular(no.type)) {
        const tamanhoFonte = no.type === "text" ? (no.fontSize ?? 14) : 14;
        const area = agrupador
            ? { x: 14, y: 15, width: no.width - 28, height: no.height - 28, align: "start" }
            : {
                x: no.type === "text" ? 4 : no.width / 2,
                y: no.type === "text"
                    ? Math.max(0, (no.height - tamanhoFonte * 1.3) / 2)
                    : (no.height + (icone ? 32 : 0)) / 2,
                width: no.width - (no.type === "text" ? 8 : 24),
                height: no.height - (icone ? 42 : 18),
                align: no.type === "text" ? "start" : "middle"
            };
        grupo.append(criarTextoSvg(
            no.label,
            area,
            agrupador ? "diagram-lane-label" : "diagram-node-label",
            corTexto,
            tamanhoFonte
        ));
    }

    if (no.id === estado.selecionadoId && ehConectavel(no.type)) {
        grupo.append(criarSvg("circle", {
            cx: String(no.width), cy: String(no.height / 2), r: "9",
            class: "diagram-connect-handle",
            "data-connect-handle": no.id,
            tabindex: "0",
            "aria-label": "Arrastar para conectar"
        }));
        grupo.append(criarSvg("path", {
            d: `M ${no.width - 3} ${no.height / 2} h 6 m -3 -3 v 6`,
            class: "diagram-connect-plus",
            "pointer-events": "none"
        }));
    }

    if (no.id === estado.selecionadoId && agrupador) {
        adicionarAlcasRedimensionamento(grupo, no);
    }
    if (no.id === estado.selecionadoId && no.type === "line") {
        adicionarAlcasLinha(grupo, no);
    }

    return grupo;
}

function adicionarAlcasLinha(grupo, linha) {
    const alcas = [
        { tipo: "start", x: 0, y: linha.height / 2, rotulo: "Estender pela ponta inicial" },
        { tipo: "end", x: linha.width, y: linha.height / 2, rotulo: "Estender pela ponta final" },
        { tipo: "rotate", x: linha.width / 2, y: -32, rotulo: "Rotacionar linha" }
    ];

    grupo.append(criarSvg("line", {
        x1: String(linha.width / 2),
        y1: String(linha.height / 2),
        x2: String(linha.width / 2),
        y2: "-23",
        class: "diagram-line-rotation-stem",
        "pointer-events": "none"
    }));
    for (const alca of alcas) {
        grupo.append(criarSvg("circle", {
            cx: String(alca.x),
            cy: String(alca.y),
            r: alca.tipo === "rotate" ? "7" : "6",
            class: `diagram-line-handle diagram-line-handle-${alca.tipo}`,
            "data-cell-id": linha.id,
            "data-line-handle": alca.tipo,
            tabindex: "0",
            role: "button",
            "aria-label": alca.rotulo
        }));
    }
}

function adicionarAlcasRedimensionamento(grupo, agrupador) {
    const posicoes = {
        nw: [0, 0],
        n: [agrupador.width / 2, 0],
        ne: [agrupador.width, 0],
        e: [agrupador.width, agrupador.height / 2],
        se: [agrupador.width, agrupador.height],
        s: [agrupador.width / 2, agrupador.height],
        sw: [0, agrupador.height],
        w: [0, agrupador.height / 2]
    };
    const descricoes = {
        nw: "pelo canto superior esquerdo",
        n: "pela borda superior",
        ne: "pelo canto superior direito",
        e: "pela borda direita",
        se: "pelo canto inferior direito",
        s: "pela borda inferior",
        sw: "pelo canto inferior esquerdo",
        w: "pela borda esquerda"
    };
    const tamanho = 12;

    for (const [alca, [x, y]] of Object.entries(posicoes)) {
        grupo.append(criarSvg("rect", {
            x: String(x - tamanho / 2),
            y: String(y - tamanho / 2),
            width: String(tamanho),
            height: String(tamanho),
            rx: "2",
            class: `diagram-resize-handle diagram-resize-${alca}`,
            "data-resize-handle": alca,
            "data-cell-id": agrupador.id,
            tabindex: "0",
            role: "button",
            "aria-label": `Redimensionar ${descricoes[alca]}`
        }));
    }
}

function criarFluxoSvg(fluxo, porId, selecionadoId, paleta) {
    const origem = porId.get(fluxo.sourceId);
    const destino = porId.get(fluxo.targetId);
    if (!origem || !destino) {
        return criarSvg("g");
    }

    const pontos = calcularPontosFluxo(origem, destino, fluxo.vertices ?? []);
    const caminho = pontos.map((ponto, indice) =>
        `${indice === 0 ? "M" : "L"} ${ponto.x} ${ponto.y}`).join(" ");
    const cor = (fluxo.usesDefaultStroke ?? fluxo.usesDefaultColors) ? paleta.fluxo : fluxo.stroke;
    const marcadorId = `diagram-arrow-${fluxo.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const grupo = criarSvg("g", {
        class: `diagram-flow${fluxo.id === selecionadoId ? " is-selected" : ""}`,
        "data-cell-id": fluxo.id
    });
    const definicoes = criarSvg("defs");
    const marcador = criarSvg("marker", {
        id: marcadorId,
        viewBox: "0 0 12 12",
        refX: "10",
        refY: "6",
        markerWidth: "8",
        markerHeight: "8",
        orient: "auto"
    });
    marcador.append(criarSvg("path", { d: "M 1 1 L 10 6 L 1 11 z", fill: cor }));
    definicoes.append(marcador);
    const linha = criarSvg("path", {
        d: caminho,
        fill: "none",
        stroke: cor,
        "stroke-width": "2.5",
        "marker-end": `url(#${marcadorId})`,
        class: "diagram-flow-line"
    });
    grupo.append(definicoes, linha);

    if (fluxo.label) {
        const meio = obterPontoMedio(pontos);
        const largura = Math.max(34, Math.min(180, fluxo.label.length * 7 + 16));
        const posicaoRotulo = { x: meio.x, y: meio.y - 16 };
        grupo.append(criarSvg("rect", {
            x: String(posicaoRotulo.x - largura / 2), y: String(posicaoRotulo.y - 13),
            width: String(largura), height: "26", rx: "4",
            class: "diagram-flow-label-bg"
        }));
        const texto = criarSvg("text", {
            x: String(posicaoRotulo.x), y: String(posicaoRotulo.y + 4),
            class: "diagram-flow-label",
            style: `fill: ${fluxo.usesDefaultLabelColor === false ? fluxo.labelColor : paleta.texto}`
        });
        texto.textContent = fluxo.label;
        grupo.append(texto);
    }
    return grupo;
}

export function calcularPontosFluxo(origem, destino, vertices) {
    const centroOrigem = centro(origem);
    const centroDestino = centro(destino);
    if (vertices.length > 0) {
        const primeiro = vertices[0];
        const ultimo = vertices[vertices.length - 1];
        return [
            pontoNaBorda(origem, primeiro.x - centroOrigem.x, primeiro.y - centroOrigem.y),
            ...vertices,
            pontoNaBorda(destino, ultimo.x - centroDestino.x, ultimo.y - centroDestino.y)
        ];
    }

    const deltaX = centroDestino.x - centroOrigem.x;
    const deltaY = centroDestino.y - centroOrigem.y;
    return [
        pontoNaBorda(origem, deltaX, deltaY),
        pontoNaBorda(destino, -deltaX, -deltaY)
    ];
}

function pontoNaBorda(no, deltaX, deltaY) {
    const meioX = no.width / 2;
    const meioY = no.height / 2;
    const distancia = Math.hypot(deltaX, deltaY);
    if (distancia < 0.001) {
        return centro(no);
    }
    if (ehNoCircular(no.type)) {
        const escala = raioNoCircular(no) / distancia;
        return { x: no.x + meioX + deltaX * escala, y: no.y + meioY + deltaY * escala };
    }

    const escalaX = Math.abs(deltaX) < 0.001 ? Infinity : meioX / Math.abs(deltaX);
    const escalaY = Math.abs(deltaY) < 0.001 ? Infinity : meioY / Math.abs(deltaY);
    const escala = Math.min(escalaX, escalaY);
    return { x: no.x + meioX + deltaX * escala, y: no.y + meioY + deltaY * escala };
}

function raioNoCircular(no) {
    return Math.min(no.width, no.height) / 2 - (no.type === "initial" ? 2 : 3);
}

function centro(no) {
    return { x: no.x + no.width / 2, y: no.y + no.height / 2 };
}

function obterPontoMedio(pontos) {
    let comprimentoTotal = 0;
    const comprimentos = [];
    for (let indice = 1; indice < pontos.length; indice++) {
        const distancia = Math.hypot(
            pontos[indice].x - pontos[indice - 1].x,
            pontos[indice].y - pontos[indice - 1].y
        );
        comprimentos.push(distancia);
        comprimentoTotal += distancia;
    }

    let restante = comprimentoTotal / 2;
    for (let indice = 0; indice < comprimentos.length; indice++) {
        const comprimento = comprimentos[indice];
        if (restante <= comprimento) {
            const proporcao = comprimento === 0 ? 0 : restante / comprimento;
            return {
                x: pontos[indice].x + (pontos[indice + 1].x - pontos[indice].x) * proporcao,
                y: pontos[indice].y + (pontos[indice + 1].y - pontos[indice].y) * proporcao
            };
        }
        restante -= comprimento;
    }
    return pontos[0];
}

function criarTextoSvg(texto, area, classe, corTexto, tamanhoFonte = 14) {
    const elemento = criarSvg("text", {
        x: String(area.x),
        y: String(area.y),
        class: classe,
        "font-size": String(tamanhoFonte),
        style: `fill: ${corTexto}`,
        "text-anchor": area.align,
        "dominant-baseline": area.align === "middle" ? "middle" : "hanging"
    });
    const palavras = String(texto ?? "").split(/\s+/).filter(Boolean);
    const alturaLinha = tamanhoFonte * 1.3;
    const maximoCaracteres = Math.max(1, Math.floor(area.width / (tamanhoFonte * 0.58)));
    const linhas = [];
    let linha = "";
    for (const palavra of palavras) {
        const candidata = linha ? `${linha} ${palavra}` : palavra;
        if (candidata.length > maximoCaracteres && linha) {
            linhas.push(linha);
            linha = palavra;
        } else {
            linha = candidata;
        }
    }
    if (linha) {
        linhas.push(linha);
    }

    const deslocamentoInicial = area.align === "middle"
        ? -((Math.max(linhas.length, 1) - 1) * alturaLinha) / 2
        : 0;
    linhas.forEach((conteudo, indice) => {
        const tspan = criarSvg("tspan", {
            x: String(area.x),
            dy: String(indice === 0 ? deslocamentoInicial : alturaLinha)
        });
        tspan.textContent = conteudo;
        elemento.append(tspan);
    });
    return elemento;
}

function criarSvg(tag, atributos = {}) {
    const elemento = document.createElementNS(SVG_NS, tag);
    for (const [nome, valor] of Object.entries(atributos)) {
        elemento.setAttribute(nome, valor);
    }
    return elemento;
}
