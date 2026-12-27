import {
    ModeloDiagrama,
    criarDocumento,
    criarNo,
    serializarDocumento
} from "./documento.mjs";
import { obterPaletaTema, normalizarCor } from "./cores-tema.mjs";
import { HistoricoDocumento } from "./historico.mjs";
import { InteracoesCanvas } from "./interacoes-canvas.mjs";
import { RenderizadorSvg } from "./renderizador-svg.mjs";
import { CoordenadorSalvamento } from "./salvamento.mjs";
import { normalizarDeltaScroll, ViewportDiagrama } from "./viewport.mjs";

const root = document.getElementById("diagrama-editor");
if (root) {
    iniciarEditor(root);
}

function iniciarEditor(root) {
    const canvas = root.querySelector("#diagrama-canvas");
    if (!canvas) {
        return;
    }

    const controles = obterControles(root);
    const modelo = new ModeloDiagrama(criarDocumento(root.dataset.diagramJson));
    const renderizador = new RenderizadorSvg(canvas);
    let selecionadoId = null;
    let conexaoTemporaria = null;
    let temporizadorHistorico = null;

    function renderizar() {
        renderizador.renderizar(modelo, {
            ...viewport.estado,
            selecionadoId,
            conexao: conexaoTemporaria,
            paleta: obterPaletaTema()
        });
        controles.zoomValor.textContent = `${Math.round(viewport.estado.escala * 100)}%`;
    }

    const viewport = new ViewportDiagrama(renderizar);
    const salvar = new CoordenadorSalvamento({
        url: root.dataset.saveUrl,
        token: root.querySelector('input[name="__RequestVerificationToken"]')?.value ?? "",
        obterDados: () => ({
            titulo: controles.titulo.value,
            dadosJson: serializarDocumento(modelo.documento)
        }),
        atualizarStatus: atualizarStatusSalvamento
    });

    const historico = new HistoricoDocumento(capturarEstado(), (estado) => {
        controles.desfazer.disabled = !estado.podeDesfazer;
        controles.refazer.disabled = !estado.podeRefazer;
    });

    modelo.assinar(renderizar);
    renderizador.ajustarTamanho();
    renderizar();
    registrarInteracoes();
    registrarEventosInterface();
    observarRedimensionamento();

    function obterControles(elemento) {
        return {
            titulo: elemento.querySelector("#diagrama-titulo"),
            status: elemento.querySelector("#diagrama-save-status"),
            propriedades: elemento.querySelector("#diagrama-properties"),
            texto: elemento.querySelector("#elemento-label"),
            preenchimento: elemento.querySelector("#elemento-fill-color"),
            campoPreenchimento: elemento.querySelector("#elemento-fill-property"),
            borda: elemento.querySelector("#elemento-border-color"),
            textoCor: elemento.querySelector("#elemento-label-color"),
            desfazer: elemento.querySelector("#diagrama-undo"),
            refazer: elemento.querySelector("#diagrama-redo"),
            remover: elemento.querySelector("#diagrama-delete-selection"),
            salvar: elemento.querySelector("#diagrama-save-now"),
            enquadrar: elemento.querySelector("#diagrama-fit"),
            zoomMenos: elemento.querySelector("#diagrama-zoom-out"),
            zoomMais: elemento.querySelector("#diagrama-zoom-in"),
            zoomValor: elemento.querySelector("#diagrama-zoom-value")
        };
    }

    function registrarInteracoes() {
        new InteracoesCanvas({
            canvas,
            modelo,
            renderizador,
            viewport,
            selecionar: selecionarElemento,
            aoAlterar: marcarAlteracao,
            aoPreview: atualizarPreviewConexao,
            obterPaleta: obterPaletaTema
        });

        canvas.addEventListener("wheel", controlarZoomPelaRoda, { passive: false });
    }

    function registrarEventosInterface() {
        root.querySelectorAll("[data-add-node]").forEach((botao) => {
            botao.addEventListener("click", () => adicionarElemento(botao.dataset.addNode));
        });
        controles.salvar.addEventListener("click", () => salvar.salvarAgora());
        controles.desfazer.addEventListener("click", desfazer);
        controles.refazer.addEventListener("click", refazer);
        controles.remover.addEventListener("click", removerSelecionado);
        controles.enquadrar.addEventListener("click", enquadrarDiagrama);
        controles.zoomMais.addEventListener("click", () => aplicarZoomPeloBotao(1));
        controles.zoomMenos.addEventListener("click", () => aplicarZoomPeloBotao(-1));
        controles.texto.addEventListener("input", atualizarTextoSelecionado);
        controles.preenchimento.addEventListener("input", atualizarPreenchimentoSelecionado);
        controles.borda.addEventListener("input", atualizarBordaSelecionada);
        controles.textoCor.addEventListener("input", atualizarCorTextoSelecionado);
        controles.titulo.addEventListener("input", marcarAlteracao);
        document.addEventListener("keydown", controlarTeclado);
        observarMudancaDeTema();
        window.addEventListener("beforeunload", avisarAlteracoesPendentes);
    }

    function observarRedimensionamento() {
        let larguraAnterior = canvas.clientWidth;
        let alturaAnterior = canvas.clientHeight;
        const observador = new ResizeObserver(() => {
            const larguraAtual = canvas.clientWidth;
            const alturaAtual = canvas.clientHeight;
            if (larguraAtual === larguraAnterior && alturaAtual === alturaAnterior) {
                return;
            }

            renderizador.ajustarTamanho();
            viewport.enquadrar(renderizador.enquadrar(modelo.celulas, viewport.estado));
            larguraAnterior = larguraAtual;
            alturaAnterior = alturaAtual;
        });
        observador.observe(canvas);
    }

    function atualizarStatusSalvamento(texto, classe = "") {
        controles.status.textContent = texto;
        controles.status.classList.toggle("is-error", classe === "erro");
        controles.status.classList.toggle("is-saving", classe === "salvando");
    }

    function selecionarElemento(id) {
        selecionadoId = id;
        const celula = id ? modelo.obter(id) : null;
        controles.propriedades.hidden = !celula;
        if (celula) {
            controles.texto.value = celula.label ?? "";
            controles.texto.disabled = celula.type === "initial" || celula.type === "final";
            controles.texto.placeholder = celula.type === "flow" ? "Ex.: [sim]" : "Texto do elemento";
            controles.campoPreenchimento.hidden =
                celula.type === "flow" || celula.type === "initial" || celula.type === "final";
            controles.preenchimento.value = obterCorPreenchimento(celula);
            controles.borda.value = obterCorBorda(celula);
            controles.textoCor.value = obterCorTexto(celula);
        }
        renderizar();
    }

    function obterCorPreenchimento(celula) {
        const paleta = obterPaletaTema();
        const corPadrao = celula.type === "lane" ? paleta.faixa : paleta.fundo;
        const usaCorPadrao = celula.usesDefaultFill ?? celula.usesDefaultColors;
        return normalizarCor(usaCorPadrao ? corPadrao : celula.fill, corPadrao);
    }

    function obterCorBorda(celula) {
        const paleta = obterPaletaTema();
        const corPadrao = celula.type === "flow" ? paleta.fluxo : paleta.borda;
        const usaCorPadrao = celula.usesDefaultStroke ?? celula.usesDefaultColors;
        return normalizarCor(usaCorPadrao ? corPadrao : celula.stroke, corPadrao);
    }

    function obterCorTexto(celula) {
        const paleta = obterPaletaTema();
        const usaCorPadrao = celula.usesDefaultLabelColor !== false;
        return normalizarCor(usaCorPadrao ? paleta.texto : celula.labelColor, paleta.texto);
    }

    function adicionarElemento(tipo) {
        const paleta = obterPaletaTema();
        const deslocamento = modelo.celulas.filter((celula) => celula.type !== "flow").length % 5;
        const centro = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        const diagrama = {
            x: (centro.x - viewport.estado.x) / viewport.estado.escala,
            y: (centro.y - viewport.estado.y) / viewport.estado.escala
        };
        const no = criarNo(
            tipo,
            Math.max(0, diagrama.x - 82 + (deslocamento - 2) * 22),
            Math.max(0, diagrama.y - 36 + (deslocamento - 2) * 28),
            paleta
        );
        modelo.adicionar(no);
        selecionarElemento(no.id);
        marcarAlteracao();
        if (tipo !== "initial" && tipo !== "final") {
            controles.texto.focus();
            controles.texto.select();
        }
    }

    function atualizarTextoSelecionado() {
        const celula = obterSelecionado();
        if (!celula || celula.type === "initial" || celula.type === "final") {
            return;
        }
        modelo.atualizar(celula.id, { label: controles.texto.value });
        marcarAlteracao();
    }

    function atualizarPreenchimentoSelecionado() {
        const celula = obterSelecionado();
        if (!celula || celula.type === "flow") {
            return;
        }

        modelo.atualizar(celula.id, {
            usesDefaultFill: false,
            fill: controles.preenchimento.value
        });
        marcarAlteracao();
    }

    function atualizarBordaSelecionada() {
        const celula = obterSelecionado();
        if (!celula) {
            return;
        }

        modelo.atualizar(celula.id, {
            usesDefaultStroke: false,
            stroke: controles.borda.value
        });
        marcarAlteracao();
    }

    function atualizarCorTextoSelecionado() {
        const celula = obterSelecionado();
        if (!celula) {
            return;
        }

        modelo.atualizar(celula.id, {
            usesDefaultLabelColor: false,
            labelColor: controles.textoCor.value
        });
        marcarAlteracao();
    }

    function removerSelecionado() {
        const celula = obterSelecionado();
        if (!celula) {
            return;
        }
        modelo.remover(celula.id);
        selecionarElemento(null);
        marcarAlteracao();
    }

    function controlarTeclado(evento) {
        const alvo = evento.target;
        const editandoTexto = alvo instanceof HTMLElement &&
            (alvo.isContentEditable || alvo.matches("input, textarea, select"));
        const comando = evento.ctrlKey || evento.metaKey;
        if (editandoTexto || evento.altKey) {
            return;
        }

        const deslocamentos = {
            ArrowLeft: [-1, 0],
            ArrowUp: [0, -1],
            ArrowRight: [1, 0],
            ArrowDown: [0, 1]
        };
        const deslocamento = deslocamentos[evento.key];
        const celula = obterSelecionado();
        if (document.activeElement === canvas && celula && celula.type !== "flow" &&
            deslocamento && !comando) {
            const passo = evento.shiftKey ? 1 : 10;
            modelo.mover(celula.id, celula.x + deslocamento[0] * passo, celula.y + deslocamento[1] * passo);
            evento.preventDefault();
            marcarAlteracao();
            return;
        }

        if (comando && evento.key.toLowerCase() === "z") {
            evento.preventDefault();
            evento.shiftKey ? refazer() : desfazer();
        } else if (comando && evento.key.toLowerCase() === "y") {
            evento.preventDefault();
            refazer();
        } else if (!comando && (evento.key === "Delete" || evento.key === "Backspace") && celula) {
            evento.preventDefault();
            removerSelecionado();
        }
    }

    function desfazer() {
        registrarHistoricoImediatamente();
        if (historico.desfazer()) {
            aplicarEstado(historico.estadoAtual);
        }
    }

    function refazer() {
        registrarHistoricoImediatamente();
        if (historico.refazer()) {
            aplicarEstado(historico.estadoAtual);
        }
    }

    function registrarHistoricoImediatamente() {
        clearTimeout(temporizadorHistorico);
        historico.registrar(capturarEstado());
    }

    function aplicarEstado(estadoSerializado) {
        const estado = JSON.parse(estadoSerializado);
        controles.titulo.value = estado.titulo;
        modelo.substituir(estado.documento);
        if (selecionadoId && !modelo.obter(selecionadoId)) {
            selecionarElemento(null);
        } else {
            renderizar();
        }
        salvar.marcarAlteracao();
    }

    function capturarEstado() {
        return JSON.stringify({
            titulo: controles.titulo.value,
            documento: modelo.documento
        });
    }

    function marcarAlteracao() {
        salvar.marcarAlteracao();
        clearTimeout(temporizadorHistorico);
        temporizadorHistorico = setTimeout(() => {
            historico.registrar(capturarEstado());
        }, 250);
    }

    function controlarZoomPelaRoda(evento) {
        evento.preventDefault();
        const ponto = renderizador.pontoDoCanvas(evento);
        const delta = normalizarDeltaScroll(evento, canvas.clientHeight);
        viewport.zoomPor(delta, ponto);
    }

    function aplicarZoomPeloBotao(direcao) {
        const ponto = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        viewport.zoomEm(ponto, direcao > 0 ? 1.15 : 1 / 1.15);
    }

    function enquadrarDiagrama() {
        viewport.enquadrar(renderizador.enquadrar(modelo.celulas, viewport.estado));
    }

    function atualizarPreviewConexao(estado) {
        conexaoTemporaria = estado
            ? { origem: estado.origem, destino: estado.destino }
            : null;
        renderizar();
    }

    function observarMudancaDeTema() {
        new MutationObserver(() => {
            if (selecionadoId) {
                selecionarElemento(selecionadoId);
            } else {
                renderizar();
            }
        }).observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["data-theme"]
        });
    }

    function avisarAlteracoesPendentes(evento) {
        if (salvar.possuiAlteracoesPendentes) {
            evento.preventDefault();
            evento.returnValue = "";
        }
    }

    function obterSelecionado() {
        return selecionadoId ? modelo.obter(selecionadoId) : null;
    }
}
