export class CoordenadorSalvamento {
    #url;
    #token;
    #obterDados;
    #atualizarStatus;
    #revisao = 0;
    #revisaoSalva = 0;
    #temporizador = null;
    #salvando = false;
    #falhou = false;

    constructor({ url, token, obterDados, atualizarStatus }) {
        this.#url = url;
        this.#token = token;
        this.#obterDados = obterDados;
        this.#atualizarStatus = atualizarStatus;
    }

    get possuiAlteracoesPendentes() {
        return this.#revisao !== this.#revisaoSalva;
    }

    marcarAlteracao() {
        this.#revisao++;
        this.#falhou = false;
        this.#atualizarStatus("Alterações pendentes", "salvando");
        clearTimeout(this.#temporizador);
        this.#temporizador = setTimeout(() => {
            this.#temporizador = null;
            this.salvar();
        }, 900);
    }

    async salvarAgora() {
        this.#falhou = false;
        if (!this.possuiAlteracoesPendentes) {
            this.#revisao++;
        }
        clearTimeout(this.#temporizador);
        this.#temporizador = null;
        return this.salvar();
    }

    async salvar() {
        clearTimeout(this.#temporizador);
        this.#temporizador = null;
        if (this.#salvando || !this.possuiAlteracoesPendentes) {
            return;
        }

        this.#salvando = true;
        const revisaoEnviada = this.#revisao;
        this.#atualizarStatus("Salvando…", "salvando");

        try {
            const corpo = new URLSearchParams({
                __RequestVerificationToken: this.#token,
                ...this.#obterDados()
            });
            const resposta = await fetch(this.#url, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
                body: corpo.toString(),
                credentials: "same-origin"
            });
            const dados = await resposta.json().catch(() => ({}));
            if (!resposta.ok) {
                throw new Error(dados.erro || "Não foi possível salvar o diagrama.");
            }

            this.#revisaoSalva = revisaoEnviada;
            this.#atualizarStatus(
                this.possuiAlteracoesPendentes ? "Salvando…" : "Todas as alterações salvas",
                this.possuiAlteracoesPendentes ? "salvando" : ""
            );
        } catch (erro) {
            this.#falhou = true;
            this.#atualizarStatus(erro.message || "Falha ao salvar. Tente novamente.", "erro");
        } finally {
            this.#salvando = false;
            if (this.possuiAlteracoesPendentes && !this.#falhou && this.#temporizador === null) {
                this.#temporizador = setTimeout(() => {
                    this.#temporizador = null;
                    this.salvar();
                }, 300);
            }
        }
    }
}
