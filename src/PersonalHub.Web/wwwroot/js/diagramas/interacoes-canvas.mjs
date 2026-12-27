export class InteracoesCanvas {
    #canvas;
    #modelo;
    #renderizador;
    #viewport;
    #selecionar;
    #aoAlterar;
    #aoPreview;
    #obterPaletaAtual;
    #estadoPonteiro = null;

    constructor({ canvas, modelo, renderizador, viewport, selecionar, aoAlterar, aoPreview, obterPaleta }) {
        this.#canvas = canvas;
        this.#modelo = modelo;
        this.#renderizador = renderizador;
        this.#viewport = viewport;
        this.#selecionar = selecionar;
        this.#aoAlterar = aoAlterar;
        this.#aoPreview = aoPreview;
        this.#obterPaletaAtual = obterPaleta;
        this.#registrarEventos();
    }

    #registrarEventos() {
        this.#canvas.addEventListener("pointerdown", (evento) => this.#aoIniciarPonteiro(evento));
        this.#canvas.addEventListener("pointermove", (evento) => this.#aoMoverPonteiro(evento));
        this.#canvas.addEventListener("pointerup", (evento) => this.#aoFinalizarPonteiro(evento));
        this.#canvas.addEventListener("pointercancel", (evento) => this.#aoFinalizarPonteiro(evento));
        this.#canvas.addEventListener("lostpointercapture", (evento) => this.#aoFinalizarPonteiro(evento));
    }

    #aoIniciarPonteiro(evento) {
        if (evento.button !== 0) {
            return;
        }

        const alvo = evento.target instanceof Element ? evento.target : null;
        const alcaRedimensionamento = alvo?.closest("[data-resize-handle]");
        const alca = alvo?.closest("[data-connect-handle]");
        const elemento = alvo?.closest("[data-cell-id]");

        if (evento.ctrlKey) {
            this.#estadoPonteiro = {
                tipo: "pan",
                pointerId: evento.pointerId,
                x: evento.clientX,
                y: evento.clientY
            };
            this.#canvas.classList.add("is-panning");
            this.#capturarPonteiro(evento);
            evento.preventDefault();
            return;
        }

        if (alcaRedimensionamento) {
            const agrupador = this.#modelo.obter(alcaRedimensionamento.dataset.cellId);
            if (!agrupador) {
                return;
            }
            this.#selecionar(agrupador.id);
            this.#estadoPonteiro = {
                tipo: "redimensionar",
                pointerId: evento.pointerId,
                id: agrupador.id,
                alca: alcaRedimensionamento.dataset.resizeHandle,
                pontoInicial: this.#renderizador.pontoDoDiagrama(evento, this.#viewport.estado),
                xInicial: agrupador.x,
                yInicial: agrupador.y,
                larguraInicial: agrupador.width,
                alturaInicial: agrupador.height,
                moveu: false
            };
            this.#capturarPonteiro(evento);
            evento.preventDefault();
            evento.stopPropagation();
            return;
        }

        if (alca) {
            const origem = this.#modelo.obter(alca.dataset.connectHandle);
            if (!origem) {
                return;
            }
            this.#selecionar(origem.id);
            this.#estadoPonteiro = {
                tipo: "conectar",
                pointerId: evento.pointerId,
                origemId: origem.id,
                origem: { x: origem.x + origem.width, y: origem.y + origem.height / 2 },
                destino: this.#renderizador.pontoDoDiagrama(evento, this.#viewport.estado)
            };
            this.#aoPreview(this.#estadoPonteiro);
            this.#capturarPonteiro(evento);
            evento.preventDefault();
            evento.stopPropagation();
            return;
        }

        if (!elemento) {
            this.#selecionar(null);
            return;
        }

        const id = elemento.dataset.cellId;
        const celula = this.#modelo.obter(id);
        this.#selecionar(id);
        this.#canvas.focus({ preventScroll: true });
        if (!celula) {
            return;
        }

        const pontoInicial = this.#renderizador.pontoDoDiagrama(evento, this.#viewport.estado);
        if (celula.type === "flow") {
            this.#estadoPonteiro = {
                tipo: "arrastar-fluxo",
                pointerId: evento.pointerId,
                id,
                pontoInicial,
                verticesIniciais: criarVerticesParaArrastar(celula, this.#modelo),
                moveu: false
            };
            this.#capturarPonteiro(evento);
            evento.preventDefault();
            return;
        }

        this.#estadoPonteiro = {
            tipo: "arrastar",
            pointerId: evento.pointerId,
            id,
            pontoInicial,
            xInicial: celula.x,
            yInicial: celula.y,
            moveu: false
        };
        this.#capturarPonteiro(evento);
        evento.preventDefault();
    }

    #aoMoverPonteiro(evento) {
        if (!this.#estadoPonteiro || evento.pointerId !== this.#estadoPonteiro.pointerId) {
            return;
        }

        if (this.#estadoPonteiro.tipo === "pan") {
            const dx = evento.clientX - this.#estadoPonteiro.x;
            const dy = evento.clientY - this.#estadoPonteiro.y;
            this.#estadoPonteiro.x = evento.clientX;
            this.#estadoPonteiro.y = evento.clientY;
            this.#viewport.mover(dx, dy);
            return;
        }

        const ponto = this.#renderizador.pontoDoDiagrama(evento, this.#viewport.estado);
        if (this.#estadoPonteiro.tipo === "arrastar") {
            const deslocamentoX = ponto.x - this.#estadoPonteiro.pontoInicial.x;
            const deslocamentoY = ponto.y - this.#estadoPonteiro.pontoInicial.y;
            if (!this.#estadoPonteiro.moveu && Math.hypot(deslocamentoX, deslocamentoY) < 2) {
                return;
            }
            this.#estadoPonteiro.moveu = true;
            this.#modelo.mover(
                this.#estadoPonteiro.id,
                this.#estadoPonteiro.xInicial + deslocamentoX,
                this.#estadoPonteiro.yInicial + deslocamentoY
            );
            return;
        }

        if (this.#estadoPonteiro.tipo === "redimensionar") {
            const deslocamentoX = ponto.x - this.#estadoPonteiro.pontoInicial.x;
            const deslocamentoY = ponto.y - this.#estadoPonteiro.pontoInicial.y;
            if (!this.#estadoPonteiro.moveu && Math.hypot(deslocamentoX, deslocamentoY) < 2) {
                return;
            }
            this.#estadoPonteiro.moveu = true;
            const dimensoes = calcularRedimensionamentoAgrupador(
                {
                    x: this.#estadoPonteiro.xInicial,
                    y: this.#estadoPonteiro.yInicial,
                    width: this.#estadoPonteiro.larguraInicial,
                    height: this.#estadoPonteiro.alturaInicial
                },
                this.#estadoPonteiro.alca,
                deslocamentoX,
                deslocamentoY
            );
            this.#modelo.atualizar(this.#estadoPonteiro.id, dimensoes);
            return;
        }

        if (this.#estadoPonteiro.tipo === "arrastar-fluxo") {
            const deslocamentoX = ponto.x - this.#estadoPonteiro.pontoInicial.x;
            const deslocamentoY = ponto.y - this.#estadoPonteiro.pontoInicial.y;
            if (!this.#estadoPonteiro.moveu && Math.hypot(deslocamentoX, deslocamentoY) < 2) {
                return;
            }
            this.#estadoPonteiro.moveu = true;
            this.#modelo.moverFluxo(
                this.#estadoPonteiro.id,
                this.#estadoPonteiro.verticesIniciais.map((vertice) => ({
                    x: vertice.x + deslocamentoX,
                    y: vertice.y + deslocamentoY
                }))
            );
            return;
        }

        this.#estadoPonteiro.destino = ponto;
        this.#aoPreview(this.#estadoPonteiro);
    }

    #aoFinalizarPonteiro(evento) {
        const estado = this.#estadoPonteiro;
        if (!estado || evento.pointerId !== estado.pointerId) {
            return;
        }

        if (["arrastar", "arrastar-fluxo", "redimensionar"].includes(estado.tipo) && estado.moveu) {
            this.#aoAlterar();
        } else if (estado.tipo === "conectar") {
            const alvo = document.elementFromPoint(evento.clientX, evento.clientY);
            const grupo = alvo instanceof Element ? alvo.closest("[data-cell-id]") : null;
            const destino = grupo?.dataset.cellId;
            if (destino) {
                const fluxo = this.#modelo.conectar(estado.origemId, destino, this.#obterPaletaAtual());
                if (fluxo) {
                    this.#selecionar(destino);
                    this.#aoAlterar();
                }
            }
            this.#aoPreview(null);
        }

        if (estado.tipo === "pan") {
            this.#canvas.classList.remove("is-panning");
        }
        this.#estadoPonteiro = null;
        this.#liberarPonteiro(evento.pointerId);
    }

    #capturarPonteiro(evento) {
        this.#canvas.setPointerCapture(evento.pointerId);
    }

    #liberarPonteiro(pointerId) {
        if (this.#canvas.hasPointerCapture(pointerId)) {
            this.#canvas.releasePointerCapture(pointerId);
        }
    }

}

const LARGURA_MINIMA_AGRUPADOR = 120;
const ALTURA_MINIMA_AGRUPADOR = 100;

export function calcularRedimensionamentoAgrupador(agrupador, alca, deslocamentoX, deslocamentoY) {
    const moveEsquerda = alca.includes("w");
    const moveDireita = alca.includes("e");
    const moveTopo = alca.includes("n");
    const moveBaixo = alca.includes("s");
    let largura = agrupador.width;
    let altura = agrupador.height;
    let x = agrupador.x;
    let y = agrupador.y;

    if (moveEsquerda) {
        largura = Math.max(LARGURA_MINIMA_AGRUPADOR, agrupador.width - deslocamentoX);
        x = agrupador.x + agrupador.width - largura;
    } else if (moveDireita) {
        largura = Math.max(LARGURA_MINIMA_AGRUPADOR, agrupador.width + deslocamentoX);
    }

    if (moveTopo) {
        altura = Math.max(ALTURA_MINIMA_AGRUPADOR, agrupador.height - deslocamentoY);
        y = agrupador.y + agrupador.height - altura;
    } else if (moveBaixo) {
        altura = Math.max(ALTURA_MINIMA_AGRUPADOR, agrupador.height + deslocamentoY);
    }

    return { x, y, width: largura, height: altura };
}

function criarVerticesParaArrastar(fluxo, modelo) {
    if (fluxo.vertices?.length) {
        return fluxo.vertices.map((vertice) => ({ x: vertice.x, y: vertice.y }));
    }

    const origem = modelo.obter(fluxo.sourceId);
    const destino = modelo.obter(fluxo.targetId);
    if (!origem || !destino) {
        return [];
    }
    return [{
        x: (origem.x + origem.width / 2 + destino.x + destino.width / 2) / 2,
        y: (origem.y + origem.height / 2 + destino.y + destino.height / 2) / 2
    }];
}
