const ESCALA_MINIMA = 0.35;
const ESCALA_MAXIMA = 2.4;

export class ViewportDiagrama {
    #estado = { x: 0, y: 0, escala: 1 };
    #renderizar;

    constructor(renderizar) {
        this.#renderizar = renderizar;
    }

    get estado() {
        return { ...this.#estado };
    }

    mover(dx, dy) {
        this.#estado.x += dx;
        this.#estado.y += dy;
        this.#renderizar(this.estado);
    }

    definir(x, y) {
        this.#estado.x = x;
        this.#estado.y = y;
        this.#renderizar(this.estado);
    }

    zoomEm(ponto, fator) {
        const escalaAnterior = this.#estado.escala;
        const novaEscala = limitar(escalaAnterior * fator, ESCALA_MINIMA, ESCALA_MAXIMA);
        if (novaEscala === escalaAnterior) {
            return;
        }

        const proporcao = novaEscala / escalaAnterior;
        this.#estado.x = ponto.x - (ponto.x - this.#estado.x) * proporcao;
        this.#estado.y = ponto.y - (ponto.y - this.#estado.y) * proporcao;
        this.#estado.escala = novaEscala;
        this.#renderizar(this.estado);
    }

    zoomPor(delta, ponto) {
        this.zoomEm(ponto, Math.exp(-delta * 0.0015));
    }

    enquadrar(estadoEnquadrado) {
        this.#estado = {
            x: estadoEnquadrado.x,
            y: estadoEnquadrado.y,
            escala: limitar(estadoEnquadrado.escala, ESCALA_MINIMA, ESCALA_MAXIMA)
        };
        this.#renderizar(this.estado);
    }
}

export function normalizarDeltaScroll(evento, alturaCanvas) {
    if (evento.deltaMode === WheelEvent.DOM_DELTA_LINE) {
        return evento.deltaY * 16;
    }
    if (evento.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
        return evento.deltaY * alturaCanvas;
    }
    return evento.deltaY;
}

function limitar(valor, minimo, maximo) {
    return Math.max(minimo, Math.min(maximo, valor));
}
