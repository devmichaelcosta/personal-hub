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
        this.#canvas.addEventListener("click", (evento) => {
            if (!evento.target.closest("[data-cell-id]")) {
                this.#selecionar(null);
            }
        });
    }

    #aoIniciarPonteiro(evento) {
        if (evento.button !== 0) {
            return;
        }

        const alvo = evento.target instanceof Element ? evento.target : null;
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

        if ((estado.tipo === "arrastar" || estado.tipo === "arrastar-fluxo") && estado.moveu) {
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
