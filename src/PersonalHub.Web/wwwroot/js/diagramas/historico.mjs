export class HistoricoDocumento {
    #anterior = [];
    #posterior = [];
    #estadoAtual;
    #limite;
    #aoAlterar;

    constructor(estadoInicial, aoAlterar, limite = 100) {
        this.#estadoAtual = estadoInicial;
        this.#aoAlterar = aoAlterar;
        this.#limite = limite;
    }

    get podeDesfazer() {
        return this.#anterior.length > 0;
    }

    get podeRefazer() {
        return this.#posterior.length > 0;
    }

    get estadoAtual() {
        return this.#estadoAtual;
    }

    registrar(novoEstado) {
        if (novoEstado === this.#estadoAtual) {
            return false;
        }

        this.#anterior.push(this.#estadoAtual);
        if (this.#anterior.length > this.#limite) {
            this.#anterior.shift();
        }
        this.#estadoAtual = novoEstado;
        this.#posterior = [];
        this.#notificar();
        return true;
    }

    desfazer() {
        if (!this.podeDesfazer) {
            return false;
        }
        this.#posterior.push(this.#estadoAtual);
        this.#estadoAtual = this.#anterior.pop();
        this.#notificar();
        return true;
    }

    refazer() {
        if (!this.podeRefazer) {
            return false;
        }
        this.#anterior.push(this.#estadoAtual);
        this.#estadoAtual = this.#posterior.pop();
        this.#notificar();
        return true;
    }

    #notificar() {
        this.#aoAlterar({
            podeDesfazer: this.podeDesfazer,
            podeRefazer: this.podeRefazer,
            estado: this.#estadoAtual
        });
    }
}
