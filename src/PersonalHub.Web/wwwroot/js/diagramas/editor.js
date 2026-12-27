import {
    ModeloDiagrama,
    criarDocumento,
    criarNo,
    serializarDocumento
} from "./documento.mjs";
import { obterPaletaTema, normalizarCor } from "./cores-tema.mjs";
import { HistoricoDocumento } from "./historico.mjs";
import { InteracoesCanvas } from "./interacoes-canvas.mjs";
import { RenderizadorSvg, criarIconeNo } from "./renderizador-svg.mjs";
import { CoordenadorSalvamento } from "./salvamento.mjs";
import {
    TIPO_ARQUITETURA,
    TIPOS_DIAGRAMA,
    ehAgrupador,
    ehNoCircular,
    ehConectavel
} from "./tipos-diagrama.mjs";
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
    const tipoDiagrama = root.dataset.diagramType;
    const definicao = TIPOS_DIAGRAMA[tipoDiagrama];
    const modelo = new ModeloDiagrama(criarDocumento(root.dataset.diagramJson), tipoDiagrama);
    const renderizador = new RenderizadorSvg(canvas);
    let selecionadoId = null;
    let conexaoTemporaria = null;
    let temporizadorHistorico = null;

    function renderizar() {
        renderizador.renderizar(modelo, {
            ...viewport.estado,
            selecionadoId,
            conexao: conexaoTemporaria,
            paleta: obterPaletaTema(),
            nosArquitetura: tipoDiagrama === TIPO_ARQUITETURA ? definicao.nos : null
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
    enquadrarDiagrama();
    registrarInteracoes();
    registrarEventosInterface();
    observarRedimensionamento();

    function obterControles(elemento) {
        return {
            titulo: elemento.querySelector("#diagrama-titulo"),
            status: elemento.querySelector("#diagrama-save-status"),
            propriedades: elemento.querySelector("#diagrama-properties"),
            texto: elemento.querySelector("#elemento-label"),
            tamanho: elemento.querySelector("#elemento-tamanho"),
            largura: elemento.querySelector("#elemento-largura"),
            altura: elemento.querySelector("#elemento-altura"),
            tamanhoFonte: elemento.querySelector("#elemento-tamanho-fonte"),
            propriedadeTamanhoFonte: elemento.querySelector("#elemento-tamanho-fonte-property"),
            espessuraLinha: elemento.querySelector("#elemento-espessura-linha"),
            propriedadeEspessuraLinha: elemento.querySelector("#elemento-espessura-linha-property"),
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
        const ferramentas = root.querySelector("#diagrama-ferramentas");
        for (const [tipo, no] of Object.entries(definicao.nos)) {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "diagram-tool";
            botao.dataset.addNode = tipo;
            const nome = document.createElement("span");
            nome.textContent = no.nome;
            botao.append(criarIconeNo(tipo, no), nome);
            botao.addEventListener("click", () => adicionarElemento(tipo, no));
            ferramentas.append(botao);
        }
        controles.salvar.addEventListener("click", () => salvar.salvarAgora());
        controles.desfazer.addEventListener("click", desfazer);
        controles.refazer.addEventListener("click", refazer);
        controles.remover.addEventListener("click", removerSelecionado);
        controles.enquadrar.addEventListener("click", enquadrarDiagrama);
        controles.zoomMais.addEventListener("click", () => aplicarZoomPeloBotao(1));
        controles.zoomMenos.addEventListener("click", () => aplicarZoomPeloBotao(-1));
        controles.texto.addEventListener("input", atualizarTextoSelecionado);
        controles.tamanhoFonte.addEventListener("change", atualizarEstiloTipografico);
        controles.espessuraLinha.addEventListener("change", atualizarEstiloTipografico);
        controles.largura.addEventListener("change", atualizarTamanhoSelecionado);
        controles.altura.addEventListener("change", atualizarTamanhoSelecionado);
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
            const circular = ehNoCircular(celula.type);
            const ehConexao = celula.type === "flow";
            const ehLinha = celula.type === "line";
            controles.texto.disabled = circular || ehLinha;
            controles.texto.placeholder = ehConexao ? `Ex.: ${definicao.exemploConexao}` : "Texto do elemento";
            controles.tamanho.hidden = ehConexao || celula.type === "text" || ehLinha;
            controles.largura.value = celula.width ?? "";
            controles.altura.value = celula.height ?? "";
            controles.altura.min = circular ? controles.largura.min : "24";
            controles.propriedadeTamanhoFonte.hidden = celula.type !== "text";
            controles.propriedadeEspessuraLinha.hidden = !ehLinha;
            controles.tamanhoFonte.value = celula.fontSize ?? 14;
            controles.espessuraLinha.value = celula.strokeWidth ?? 2;
            controles.campoPreenchimento.hidden = ehConexao || circular || celula.type === "text" || ehLinha;
            controles.preenchimento.value = obterCorPreenchimento(celula);
            controles.borda.value = obterCorBorda(celula);
            controles.textoCor.value = obterCorTexto(celula);
        }
        renderizar();
    }

    function obterCorPreenchimento(celula) {
        const paleta = obterPaletaTema();
        const corPadrao = ehAgrupador(celula.type) ? paleta.faixa : paleta.fundo;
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

    function adicionarElemento(tipo, noDefinido) {
        const paleta = obterPaletaTema();
        const deslocamento = modelo.celulas.filter((celula) => celula.type !== "flow").length % 5;
        const centro = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
        const diagrama = {
            x: (centro.x - viewport.estado.x) / viewport.estado.escala,
            y: (centro.y - viewport.estado.y) / viewport.estado.escala
        };
        const no = criarNo(
            tipo,
            diagrama.x - noDefinido.largura / 2 + (deslocamento - 2) * 22,
            diagrama.y - noDefinido.altura / 2 + (deslocamento - 2) * 28,
            paleta,
            { tipoDiagrama }
        );
        modelo.adicionar(no);
        selecionarElemento(no.id);
        marcarAlteracao();
        if (!ehNoCircular(tipo)) {
            controles.texto.focus();
            controles.texto.select();
        }
    }

    function atualizarTextoSelecionado() {
        const celula = obterSelecionado();
        if (!celula || ehNoCircular(celula.type) || celula.type === "line") {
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

    function atualizarTamanhoSelecionado(evento) {
        const celula = obterSelecionado();
        if (!celula || celula.type === "flow" || celula.type === "text" || celula.type === "line") {
            return;
        }

        const campo = evento.currentTarget;
        const dimensao = campo === controles.largura ? "width" : "height";
        if (!campo.reportValidity()) {
            campo.value = celula[dimensao];
            return;
        }

        const valor = campo.valueAsNumber;
        const alteracoes = ehNoCircular(celula.type) ? { width: valor, height: valor } : { [dimensao]: valor };
        modelo.atualizar(celula.id, alteracoes);
        if (ehNoCircular(celula.type)) {
            controles.largura.value = valor;
            controles.altura.value = valor;
        }
        marcarAlteracao();
    }

    function atualizarEstiloTipografico(evento) {
        const celula = obterSelecionado();
        if (!celula || (celula.type !== "text" && celula.type !== "line")) {
            return;
        }

        const texto = celula.type === "text";
        const campo = texto ? controles.tamanhoFonte : controles.espessuraLinha;
        if (!campo.reportValidity()) {
            campo.value = texto ? (celula.fontSize ?? 14) : (celula.strokeWidth ?? 2);
            return;
        }

        modelo.atualizar(celula.id, texto
            ? { fontSize: campo.valueAsNumber }
            : { strokeWidth: campo.valueAsNumber });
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
        selecionarElemento(selecionadoId && modelo.obter(selecionadoId) ? selecionadoId : null);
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
