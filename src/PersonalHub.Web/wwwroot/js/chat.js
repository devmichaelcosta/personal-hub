(() => {
    const widget = document.getElementById("chat-widget");
    if (!widget) return;

    const panel = document.getElementById("chat-panel");
    const launcher = document.getElementById("chat-launcher");
    const messages = document.getElementById("chat-messages");
    const status = document.getElementById("chat-status");
    const form = document.getElementById("chat-form");
    const input = document.getElementById("chat-input");
    const imageInput = document.getElementById("chat-image");
    const fileName = document.getElementById("chat-file-name");
    const sendButton = document.getElementById("chat-send");
    const cancelButton = document.getElementById("chat-cancel");
    const clearButton = document.getElementById("chat-clear");
    const imageTrigger = document.getElementById("chat-image-trigger");
    const imagePreview = document.getElementById("chat-image-preview");
    const imagePreviewImage = document.getElementById("chat-image-preview-image");
    const imagePreviewName = document.getElementById("chat-image-preview-name");
    const imageRemoveButton = document.getElementById("chat-image-remove");
    const loadOlderButton = document.getElementById("chat-load-older");
    const confirmationDialog = document.getElementById("chat-confirm-dialog");
    const confirmationTitle = document.getElementById("chat-confirm-title");
    const confirmationMessage = document.getElementById("chat-confirm-message");
    const confirmationAccept = document.getElementById("chat-confirm-accept");
    const csrfToken = widget.querySelector('input[name="__RequestVerificationToken"]')?.value ?? "";
    const openStorageKey = "despesas.chat.aberto";
    const mobileQuery = window.matchMedia("(max-width: 575.98px)");
    const state = {
        opcoes: null,
        busy: false,
        historyLoaded: false,
        loadingOlder: false,
        historyTask: null,
        historyLoadPromise: null,
        activeSendPromise: null,
        temMaisAntigas: false,
        idMaisAntigo: null,
        requestId: null,
        requestSignature: null,
        pendingUserMessage: null,
        abortController: null,
        objectUrl: null
    };

    const setOpen = (open, focusComposer = false, restoreFocus = true) => {
        panel.hidden = !open;
        launcher.hidden = open;
        launcher.setAttribute("aria-expanded", String(open));
        panel.setAttribute("aria-modal", String(open && mobileQuery.matches));
        try {
            localStorage.setItem(openStorageKey, open ? "true" : "false");
        } catch {
            // O estado do painel continua funcional mesmo quando o navegador bloqueia o armazenamento local.
        }

        if (open && !state.historyLoaded) iniciarCarregamentoHistorico();
        if (open && focusComposer) input.focus();
        if (!open && restoreFocus) launcher.focus();
    };

    function iniciarCarregamentoHistorico(antesDoId = null, reiniciar = false) {
        if (state.historyLoadPromise) {
            if (!reiniciar) return state.historyLoadPromise;
            const anterior = state.historyLoadPromise;
            let carregamento;
            carregamento = anterior
                .then(() => carregarHistorico(antesDoId, reiniciar))
                .finally(() => {
                    if (state.historyLoadPromise === carregamento)
                        state.historyLoadPromise = null;
                });
            state.historyLoadPromise = carregamento;
            return carregamento;
        }

        let carregamento;
        carregamento = carregarHistorico(antesDoId, reiniciar).finally(() => {
            if (state.historyLoadPromise === carregamento)
                state.historyLoadPromise = null;
        });
        state.historyLoadPromise = carregamento;
        return carregamento;
    }

    function criarRequestId() {
        if (window.crypto?.randomUUID) return window.crypto.randomUUID();
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hexadecimal = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
        return `${hexadecimal.slice(0, 8)}-${hexadecimal.slice(8, 12)}-${hexadecimal.slice(12, 16)}-${hexadecimal.slice(16, 20)}-${hexadecimal.slice(20)}`;
    }

    function assinaturaDaSolicitacao(texto, arquivo) {
        if (!arquivo) return `${texto}\u001f`;
        return `${texto}\u001f${arquivo.name}\u001f${arquivo.size}\u001f${arquivo.type}\u001f${arquivo.lastModified}`;
    }

    function criarElemento(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function irParaOFim() {
        messages.scrollTop = messages.scrollHeight;
    }

    function adicionarHorario(mensagem, criadaEm = new Date().toISOString()) {
        const data = new Date(criadaEm);
        if (Number.isNaN(data.getTime())) return;
        const horario = criarElemento(
            "time",
            "chat-message-time",
            new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data));
        horario.dateTime = data.toISOString();
        mensagem.append(horario);
    }

    function adicionarMensagemUsuario(texto, nomeArquivo, requestId) {
        const artigo = criarElemento("article", "chat-message chat-message-user");
        artigo.classList.add("is-pending");
        artigo.dataset.requestId = requestId;
        artigo.append(criarElemento("div", "chat-bubble", texto || "Imagem anexada"));
        if (nomeArquivo) artigo.append(criarElemento("span", "chat-attachment-note", `Imagem: ${nomeArquivo}`));
        adicionarHorario(artigo);
        messages.append(artigo);
        irParaOFim();
        return artigo;
    }

    function criarTabelaConsulta(cabecalhos, linhas, descricao) {
        const wrapper = criarElemento("div", "chat-table-wrap");
        const tabela = criarElemento("table", "chat-data-table");
        tabela.setAttribute("aria-label", descricao);
        const legenda = criarElemento("caption", "chat-visually-hidden", descricao);
        const thead = document.createElement("thead");
        const linhaCabecalho = document.createElement("tr");
        cabecalhos.forEach(texto => {
            const th = criarElemento("th", "", texto);
            th.scope = "col";
            linhaCabecalho.append(th);
        });
        thead.append(linhaCabecalho);
        const tbody = document.createElement("tbody");
        linhas.forEach(valores => {
            const linha = document.createElement("tr");
            valores.forEach((valor, indice) => {
                const celula = criarElemento("td", "", String(valor ?? ""));
                celula.dataset.label = cabecalhos[indice];
                linha.append(celula);
            });
            tbody.append(linha);
        });
        tabela.append(legenda, thead, tbody);
        wrapper.append(tabela);
        return wrapper;
    }

    function renderizarTabelaConsulta(container, consulta) {
        if (!consulta) return;

        if (consulta.situacoes?.length) {
            const heading = criarElemento("h4", "chat-table-heading", "Resumo por situação");
            const tabela = criarTabelaConsulta(
                ["Situação", "Lançamentos", "Total integral", "Sua parte"],
                consulta.situacoes.map(situacao => [
                    situacao.nome,
                    situacao.quantidade,
                    formatarMoeda(situacao.valorTotal),
                    formatarMoeda(situacao.parteUsuario)
                ]),
                "Resumo de despesas por situação");
            container.append(heading, tabela);
        }

        if (consulta.grupos?.length) {
            const heading = criarElemento("h4", "chat-table-heading", "Resumo por tag");
            const tabela = criarTabelaConsulta(
                ["Tag", "Lançamentos", "Total integral", "Sua parte"],
                consulta.grupos.map(grupo => [
                    grupo.nome,
                    grupo.quantidade,
                    formatarMoeda(grupo.valorTotal),
                    formatarMoeda(grupo.parteUsuario)
                ]),
                "Resumo de despesas por tag");
            container.append(heading, tabela);
        }

        if (!consulta.itens?.length) return;
        const heading = criarElemento("h4", "chat-table-heading", "Despesas do período");
        const tabela = criarTabelaConsulta(
            ["Data", "Despesa", "Situação", "Total integral", "Sua parte", "Partes"],
            consulta.itens.map(item => {
                const partes = (item.partes ?? []).map(parte => `${parte.nome}: ${formatarMoeda(parte.valor)}`).join(" · ");
                return [
                    item.data,
                    item.titulo,
                    item.situacao,
                    formatarMoeda(item.valorTotal),
                    formatarMoeda(item.parteUsuario),
                    partes || "—"
                ];
            }),
            "Lançamentos de despesas do período");
        tabela.querySelector("table").classList.add("chat-items-table");
        container.append(heading, tabela);
    }

    function formatarMoeda(valor) {
        return Number(valor ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function mostrarSugestoes() {
        const grupo = criarElemento("section", "chat-suggestions");
        grupo.setAttribute("aria-label", "Sugestões para começar");
        grupo.append(criarElemento("h3", "", "Experimente perguntar"));
        const sugestoes = [
            ["Quanto gastei este mês?", "Quanto gastei este mês?"],
            ["Quais despesas estão vencidas?", "Quais despesas estão vencidas?"],
            ["Comparar este mês com o anterior", "Compare as despesas deste mês com o mês passado."],
            ["Preparar um lançamento", "Quero preparar um lançamento de despesa."]
        ];
        sugestoes.forEach(([rotulo, texto]) => {
            const botao = criarElemento("button", "chat-suggestion", rotulo);
            botao.type = "button";
            botao.addEventListener("click", () => {
                input.value = texto;
                form.requestSubmit();
            });
            grupo.append(botao);
        });
        messages.append(grupo);
    }

    function confirmarAcao(titulo, mensagem, textoConfirmacao) {
        confirmationTitle.textContent = titulo;
        confirmationMessage.textContent = mensagem;
        confirmationAccept.textContent = textoConfirmacao;
        return new Promise(resolve => {
            confirmationDialog.addEventListener("close", () => {
                resolve(confirmationDialog.returnValue === "confirm");
            }, { once: true });
            confirmationDialog.showModal();
            confirmationDialog.querySelector('[value="cancel"]').focus();
        });
    }

    function criarCampo(label, name, value, type, options = {}) {
        const wrapper = criarElemento("label", "chat-draft-field");
        wrapper.append(criarElemento("span", "", label));
        const control = document.createElement(type === "textarea" ? "textarea" : "input");
        control.name = name;
        if (type !== "textarea") control.type = type;
        control.value = value ?? "";
        if (options.step) control.step = options.step;
        if (options.min !== undefined) control.min = options.min;
        if (options.max !== undefined) control.max = options.max;
        if (options.maxLength) control.maxLength = options.maxLength;
        wrapper.append(control);
        return wrapper;
    }

    function criarRascunho(mensagemId, rascunho) {
        const card = criarElemento("section", `chat-draft-card${rascunho.confirmado ? " is-confirmed" : ""}`);
        card.dataset.draftIndex = String(rascunho.indice);
        card.append(criarElemento("h3", "", rascunho.confirmado ? "Despesa cadastrada" : `Revisar lançamento ${rascunho.indice + 1}`));
        if (rascunho.confirmado) {
            card.append(criarElemento("p", "chat-confirmed-note", `Registrada com sucesso (despesa ${rascunho.despesaId ?? ""}).`));
            return card;
        }

        (rascunho.avisos ?? []).forEach(aviso => card.append(criarElemento("p", "chat-draft-warning", aviso)));

        const fields = criarElemento("div", "chat-draft-fields");
        const title = criarCampo("Título", "titulo", rascunho.titulo, "text", { maxLength: 100 });
        const description = criarCampo("Descrição", "descricao", rascunho.descricao, "textarea", { maxLength: 500 });
        const amount = criarCampo("Valor por parcela (R$)", "valorParcela", rascunho.valorParcela, "number", { step: "0.01", min: "0.01" });
        const date = criarCampo("Vencimento / data da compra", "vencimento", rascunho.vencimento ?? "", "date");
        const quantity = criarCampo("Quantidade de parcelas", "quantidadeParcelas", rascunho.quantidadeParcelas || 1, "number", { min: "1", max: "120", step: "1" });
        fields.append(title, description, amount, date, quantity);

        const tagLabel = criarElemento("label", "chat-draft-field");
        tagLabel.append(criarElemento("span", "", "Tag"));
        const tagSelect = document.createElement("select");
        tagSelect.name = "tag";
        tagSelect.append(new Option("Sem tag", ""));
        (state.opcoes?.tags ?? []).forEach(tag => tagSelect.append(new Option(tag, tag)));
        tagSelect.value = rascunho.tag ?? "";
        tagLabel.append(tagSelect);
        fields.append(tagLabel);

        const flags = criarElemento("div", "chat-draft-flags");
        flags.append(criarCheck("Despesa recorrente mensal", "recorrente", rascunho.recorrente));
        flags.append(criarCheck("Já foi paga", "pago", rascunho.pago));
        fields.append(flags);

        const participantGroup = criarElemento("fieldset", "chat-draft-participants");
        participantGroup.append(criarElemento("legend", "", "Envolvidos"));
        const selected = new Set(rascunho.participantes ?? []);
        if (selected.size === 0 && state.opcoes?.usuarioAtualId) selected.add(state.opcoes.usuarioAtualId);
        (state.opcoes?.usuarios ?? []).forEach(usuario => {
            const label = criarElemento("label", "chat-participant-option");
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.name = "usuariosIds";
            checkbox.value = usuario.id;
            checkbox.checked = selected.has(usuario.id);
            label.append(checkbox, document.createTextNode(usuario.nome));
            participantGroup.append(label);
        });
        fields.append(participantGroup);

        const button = criarElemento("button", "chat-draft-confirm", "Confirmar despesa");
        button.type = "button";
        button.addEventListener("click", () => confirmarRascunho(button, mensagemId, rascunho.indice, fields));
        card.append(fields, button);
        return card;
    }

    function criarCheck(text, name, checked) {
        const label = criarElemento("label", "chat-check-option");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.name = name;
        checkbox.checked = Boolean(checked);
        label.append(checkbox, document.createTextNode(text));
        return label;
    }

    function criarEdicao(mensagemId, edicao) {
        const card = criarElemento("section", `chat-draft-card chat-edit-card${edicao.confirmado ? " is-confirmed" : ""}`);
        card.dataset.editIndex = String(edicao.indice);
        card.append(criarElemento("h3", "", edicao.confirmado ? "Despesa atualizada" : `Editar despesa ${edicao.titulo}`));
        if (edicao.confirmado) {
            card.append(criarElemento("p", "chat-confirmed-note", "Alteração salva com sucesso."));
            return card;
        }

        (edicao.avisos ?? []).forEach(aviso => card.append(criarElemento("p", "chat-draft-warning", aviso)));
        const fields = criarElemento("div", "chat-draft-fields");
        fields.dataset.editFields = "true";
        fields.append(
            criarCampo("Título", "titulo", edicao.titulo, "text", { maxLength: 100 }),
            criarCampo("Descrição", "descricao", edicao.descricao, "textarea", { maxLength: 500 }),
            criarCampo(edicao.recorrente ? "Valor mensal (R$)" : "Valor por parcela (R$)", "valorParcela", edicao.valorParcela, "number", { step: "0.01", min: "0.01" }),
            criarCampo(edicao.recorrente ? "Vencimento inicial" : "Vencimento", "vencimento", edicao.vencimento, "date")
        );
        if (!edicao.recorrente) {
            fields.append(criarCampo("Quantidade de parcelas", "quantidadeParcelas", edicao.quantidadeParcelas, "number", { min: "1", max: "120", step: "1" }));
        }
        fields.append(criarCampo("Tags (separadas por vírgula)", "tags", (edicao.tags ?? []).join(", "), "text", { maxLength: 1000 }));

        const participantGroup = criarElemento("fieldset", "chat-draft-participants");
        participantGroup.append(criarElemento("legend", "", "Envolvidos"));
        const selected = new Set(edicao.participantes ?? []);
        (state.opcoes?.usuarios ?? []).forEach(usuario => {
            const label = criarElemento("label", "chat-participant-option");
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.name = "usuariosIds";
            checkbox.value = usuario.id;
            checkbox.checked = selected.has(usuario.id);
            label.append(checkbox, document.createTextNode(usuario.nome));
            participantGroup.append(label);
        });
        fields.append(participantGroup);

        const button = criarElemento("button", "chat-draft-confirm", "Salvar alteração");
        button.type = "button";
        button.addEventListener("click", () => confirmarEdicao(button, mensagemId, edicao.indice, fields));
        card.append(fields, button);
        return card;
    }

    async function confirmarEdicao(button, mensagemId, indice, fields) {
        const valor = name => fields.querySelector(`[name="${name}"]`)?.value ?? "";
        const valorParcela = valor("valorParcela");
        const tags = valor("tags").split(",").map(tag => tag.trim()).filter(Boolean);
        const confirmacao = {
            titulo: valor("titulo"),
            descricao: valor("descricao"),
            valorParcela: valorParcela !== "" && Number.isFinite(Number(valorParcela)) ? Number(valorParcela) : null,
            vencimento: valor("vencimento") || null,
            quantidadeParcelas: Number.parseInt(valor("quantidadeParcelas"), 10) || 0,
            tags,
            usuariosIds: Array.from(fields.querySelectorAll('input[name="usuariosIds"]:checked'), control => control.value)
        };
        const formData = new FormData();
        formData.append("__RequestVerificationToken", csrfToken);
        formData.append("mensagemId", String(mensagemId));
        formData.append("indice", String(indice));
        formData.append("edicaoJson", JSON.stringify(confirmacao));
        button.disabled = true;

        try {
            const response = await fetch(widget.dataset.confirmEditUrl, { method: "POST", body: formData, credentials: "same-origin" });
            const result = await response.json();
            if (!response.ok || !result.sucesso) throw new Error(result.mensagem || "Não foi possível atualizar a despesa.");
            await iniciarCarregamentoHistorico(null, true);
            definirStatus("Despesa atualizada.");
        } catch (error) {
            adicionarMensagemAssistente(String(error.message ?? error));
        } finally {
            button.disabled = false;
        }
    }

    async function confirmarRascunho(button, mensagemId, indice, fields, ignorarPossivelDuplicidade = false) {
        const formData = new FormData();
        formData.append("__RequestVerificationToken", csrfToken);
        formData.append("mensagemId", String(mensagemId));
        const confirmacao = coletarConfirmacao(fields, indice);
        Object.entries(confirmacao).forEach(([name, value]) => {
            if (name === "usuariosIds") value.forEach(id => formData.append(name, id));
            else formData.append(name, value ?? "");
        });
        formData.append("ignorarPossivelDuplicidade", ignorarPossivelDuplicidade ? "true" : "false");
        button.disabled = true;

        try {
            const response = await fetch(widget.dataset.confirmUrl, { method: "POST", body: formData, credentials: "same-origin" });
            const result = await response.json();
            if (!response.ok && result.erro === "possivel_duplicidade") {
                const prosseguir = await confirmarAcao(
                    "Possível despesa duplicada",
                    `${result.mensagem}\n\nConfira os dados antes de prosseguir.`,
                    "Registrar mesmo assim");
                if (prosseguir) return confirmarRascunho(button, mensagemId, indice, fields, true);
                return;
            }
            if (!response.ok || !result.sucesso) throw new Error(result.mensagem || "Não foi possível confirmar o lançamento.");
            await iniciarCarregamentoHistorico(null, true);
            definirStatus("Despesa cadastrada.");
        } catch (error) {
            adicionarMensagemAssistente(String(error.message ?? error));
        } finally {
            button.disabled = false;
        }
    }

    function coletarConfirmacao(fields, indice) {
        const valor = name => fields.querySelector(`[name="${name}"]`)?.value ?? "";
        const valorTexto = valor("valorParcela");
        return {
            indice,
            titulo: valor("titulo"),
            descricao: valor("descricao"),
            valorParcela: Number.isFinite(Number(valorTexto)) && valorTexto !== "" ? Number(valorTexto) : null,
            vencimento: valor("vencimento") || null,
            quantidadeParcelas: Number.parseInt(valor("quantidadeParcelas"), 10) || 0,
            recorrente: Boolean(fields.querySelector('[name="recorrente"]')?.checked),
            pago: Boolean(fields.querySelector('[name="pago"]')?.checked),
            tag: valor("tag") || null,
            usuariosIds: Array.from(fields.querySelectorAll('input[name="usuariosIds"]:checked'), control => control.value)
        };
    }

    async function confirmarLote(button, mensagemId, artigo, ignorarPossiveisDuplicidades = false) {
        const cards = Array.from(artigo.querySelectorAll(".chat-draft-card:not(.is-confirmed)"));
        const confirmacoes = cards.map(card => coletarConfirmacao(card.querySelector(".chat-draft-fields"), Number(card.dataset.draftIndex)));
        const formData = new FormData();
        formData.append("__RequestVerificationToken", csrfToken);
        formData.append("mensagemId", String(mensagemId));
        formData.append("rascunhosJson", JSON.stringify(confirmacoes));
        formData.append("ignorarPossiveisDuplicidades", ignorarPossiveisDuplicidades ? "true" : "false");
        button.disabled = true;

        try {
            const response = await fetch(widget.dataset.confirmBatchUrl, { method: "POST", body: formData, credentials: "same-origin" });
            const result = await response.json();
            if (!response.ok && result.erro === "possivel_duplicidade_lote") {
                const indices = (result.indicesComDuplicidade ?? []).map(indice => indice + 1).join(", ");
                const detalhe = indices ? ` Lançamentos para revisar: ${indices}.` : "";
                if (await confirmarAcao(
                    "Possíveis despesas duplicadas",
                    `${result.mensagem}${detalhe}`,
                    "Confirmar lote mesmo assim"))
                    return confirmarLote(button, mensagemId, artigo, true);
                return;
            }
            if (!response.ok || !result.sucesso) throw new Error(result.mensagem || "Não foi possível confirmar todas as despesas.");
            await iniciarCarregamentoHistorico(null, true);
            definirStatus("Todas as despesas foram cadastradas.");
        } catch (error) {
            adicionarMensagemAssistente(String(error.message ?? error));
        } finally {
            button.disabled = false;
        }
    }

    function renderizarMensagem(mensagem, permitirRepeticao = false, inserirNoInicio = false) {
        const artigo = criarElemento("article", `chat-message ${mensagem.papel === "user" ? "chat-message-user" : "chat-message-assistant"}`);
        artigo.dataset.messageId = String(mensagem.id);
        if (mensagem.requestId) {
            artigo.dataset.requestId = String(mensagem.requestId);
            if (mensagem.papel === "user" &&
                mensagem.requestId === state.requestId &&
                state.pendingUserMessage?.classList.contains("is-pending")) {
                artigo.classList.add("is-pending");
                state.pendingUserMessage = artigo;
            }
        }
        artigo.append(criarElemento("div", "chat-bubble", mensagem.conteudo));
        if (mensagem.consulta) renderizarTabelaConsulta(artigo, mensagem.consulta);
        if (mensagem.rascunhos?.length) {
            mensagem.rascunhos.forEach(rascunho => artigo.append(criarRascunho(mensagem.id, rascunho)));
            const pendentes = mensagem.rascunhos.filter(rascunho => !rascunho.confirmado);
            if (pendentes.length > 1) {
                const acoesLote = criarElemento("div", "chat-draft-bulk-actions");
                const botaoLote = criarElemento("button", "chat-draft-confirm chat-draft-confirm-all", `Confirmar todas as ${pendentes.length} despesas`);
                botaoLote.type = "button";
                botaoLote.addEventListener("click", () => confirmarLote(botaoLote, mensagem.id, artigo));
                acoesLote.append(botaoLote);
                artigo.append(acoesLote);
            }
        }
        if (mensagem.edicoes?.length)
            mensagem.edicoes.forEach(edicao => artigo.append(criarEdicao(mensagem.id, edicao)));
        if (permitirRepeticao && mensagem.tipo === "erro")
            artigo.append(criarBotaoRepetir(artigo));
        adicionarHorario(artigo, mensagem.criadaEm);
        if (inserirNoInicio)
            messages.insertBefore(artigo, messages.firstChild);
        else
            messages.append(artigo);
    }

    function criarBotaoRepetir(artigoErro) {
        const botao = criarElemento("button", "chat-retry", "Tentar novamente");
        botao.type = "button";
        botao.addEventListener("click", () => {
            artigoErro.remove();
            form.requestSubmit();
        });
        return botao;
    }

    function adicionarMensagemAssistente(texto, permitirRepeticao = false) {
        const artigo = criarElemento("article", "chat-message chat-message-assistant");
        artigo.append(criarElemento("div", "chat-bubble", texto));
        if (permitirRepeticao)
            artigo.append(criarBotaoRepetir(artigo));
        adicionarHorario(artigo);
        messages.append(artigo);
        irParaOFim();
    }

    function definirStatus(texto) {
        status.textContent = texto;
    }

    async function carregarHistorico(antesDoId = null, reiniciar = false) {
        if (reiniciar && state.activeSendPromise)
            await state.activeSendPromise;

        if (state.loadingOlder) {
            if (!reiniciar && antesDoId !== null) return;
            const carregamentoAtual = state.historyTask;
            if (carregamentoAtual) await carregamentoAtual;
            return carregarHistorico(antesDoId, reiniciar);
        }
        state.loadingOlder = true;
        const paginacaoAntiga = antesDoId !== null;
        const alturaAnterior = messages.scrollHeight;
        const rolagemAnterior = messages.scrollTop;
        if (paginacaoAntiga) loadOlderButton.disabled = true;

        try {
            const tarefa = (async () => {
                const url = new URL(widget.dataset.loadUrl, window.location.href);
                if (paginacaoAntiga)
                    url.searchParams.set("beforeId", String(antesDoId));
                const response = await fetch(url, { credentials: "same-origin" });
                if (!response.ok) throw new Error("Não foi possível carregar o histórico.");
                return response.json();
            })();
            state.historyTask = tarefa;
            const result = await tarefa;
            state.opcoes = result.opcoes;
            const mensagensCarregadas = result.mensagens ?? [];

            if (reiniciar || !paginacaoAntiga) {
                const mensagemPendente = state.pendingUserMessage;
                const preservarEnvioIncerto = Boolean(mensagemPendente?.classList.contains("is-pending"));
                const requestIdPendente = mensagemPendente?.dataset.requestId;
                const erroTransiente = preservarEnvioIncerto
                    ? messages.querySelector(".chat-transient-error")
                    : null;
                messages.replaceChildren();
                if (!mensagensCarregadas.length && !preservarEnvioIncerto) {
                    adicionarMensagemAssistente("Olá! Posso consultar seus gastos, comparar períodos ou preparar um lançamento. Você poderá revisar os dados antes de gravar.");
                    mostrarSugestoes();
                } else {
                    mensagensCarregadas.forEach(mensagem =>
                        renderizarMensagem(
                            mensagem,
                            mensagem.papel === "assistant" &&
                                mensagem.tipo === "erro" &&
                                mensagem.requestId === state.requestId));
                }

                if (preservarEnvioIncerto && mensagemPendente) {
                    const mensagemPersistida = Array.from(messages.querySelectorAll(".chat-message-user"))
                        .find(mensagem => mensagem.dataset.requestId === requestIdPendente);
                    const respostaPersistida = mensagensCarregadas.find(mensagem =>
                        mensagem.papel === "assistant" && mensagem.requestId === requestIdPendente);

                    if (mensagemPersistida) {
                        state.pendingUserMessage = mensagemPersistida;
                        if (respostaPersistida) {
                            mensagemPersistida.classList.remove("is-pending");
                            if (respostaPersistida.tipo !== "erro") {
                                const formularioAindaContemPedido = state.requestSignature ===
                                    assinaturaDaSolicitacao(input.value.trim(), imageInput.files?.[0]);
                                if (formularioAindaContemPedido) {
                                    input.value = "";
                                    limparAnexo();
                                }
                                state.pendingUserMessage = null;
                                state.requestId = null;
                                state.requestSignature = null;
                            }
                        } else {
                            mensagemPersistida.classList.add("is-pending");
                            if (erroTransiente) messages.append(erroTransiente);
                        }
                    } else {
                        state.pendingUserMessage = mensagemPendente;
                        messages.append(mensagemPendente);
                        if (erroTransiente) messages.append(erroTransiente);
                    }
                }
                state.idMaisAntigo = mensagensCarregadas[0]?.id ?? null;
            } else {
                [...mensagensCarregadas].reverse().forEach(mensagem =>
                    renderizarMensagem(
                        mensagem,
                        mensagem.papel === "assistant" &&
                            mensagem.tipo === "erro" &&
                            mensagem.requestId === state.requestId,
                        true));
                if (mensagensCarregadas.length)
                    state.idMaisAntigo = mensagensCarregadas[0].id;
                messages.scrollTop = messages.scrollHeight - alturaAnterior + rolagemAnterior;
            }
            state.temMaisAntigas = Boolean(result.temMaisAntigas);
            loadOlderButton.hidden = !state.temMaisAntigas || !state.idMaisAntigo;
            state.historyLoaded = true;
            definirStatus("Histórico sincronizado · processamento local");
            if (!paginacaoAntiga) irParaOFim();
        } catch (error) {
            definirStatus(String(error.message ?? error));
        } finally {
            state.loadingOlder = false;
            state.historyTask = null;
            loadOlderButton.disabled = false;
        }
    }

    async function carregarMensagensAntigas() {
        if (state.idMaisAntigo === null || !state.temMaisAntigas) return;
        await iniciarCarregamentoHistorico(state.idMaisAntigo);
    }

    function mostrarIndicadorPensando() {
        const indicador = criarElemento("article", "chat-message chat-message-assistant chat-thinking");
        indicador.dataset.thinking = "true";
        indicador.append(criarElemento("div", "chat-bubble", "A solicitação está sendo processada localmente…"));
        messages.append(indicador);
        irParaOFim();
    }

    function limparAnexo() {
        if (state.objectUrl) {
            URL.revokeObjectURL(state.objectUrl);
            state.objectUrl = null;
        }
        imageInput.value = "";
        imagePreviewImage.removeAttribute("src");
        imagePreview.hidden = true;
        fileName.textContent = "";
        imagePreviewName.textContent = "";
    }

    function atualizarPreviaImagem() {
        const arquivo = imageInput.files?.[0];
        if (!arquivo) {
            limparAnexo();
            return;
        }

        const tipoAceito = ["image/jpeg", "image/png", "image/webp"].includes(arquivo.type);
        const extensaoAceita = /\.(jpe?g|png|webp)$/i.test(arquivo.name);
        if (arquivo.size <= 0 || arquivo.size > 5 * 1024 * 1024) {
            limparAnexo();
            definirStatus("Escolha uma imagem com tamanho entre 1 byte e 5 MB.");
            return;
        }
        if (!tipoAceito && !extensaoAceita) {
            limparAnexo();
            definirStatus("Formato não suportado. Escolha uma imagem JPEG, PNG ou WebP.");
            return;
        }

        if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
        state.objectUrl = URL.createObjectURL(arquivo);
        imagePreviewImage.src = state.objectUrl;
        imagePreviewName.textContent = arquivo.name;
        fileName.textContent = arquivo.name;
        imagePreview.hidden = false;
        definirStatus("Prévia do anexo pronta. Confira a imagem antes de enviar.");
    }

    function atualizarEstadoEnvio(ocupado) {
        state.busy = ocupado;
        input.disabled = ocupado;
        imageTrigger.disabled = ocupado;
        imageRemoveButton.disabled = ocupado;
        clearButton.disabled = ocupado;
        sendButton.disabled = ocupado;
        cancelButton.hidden = !ocupado;
        cancelButton.disabled = !ocupado;
    }

    function cancelarEnvio() {
        state.abortController?.abort();
    }

    async function enviarMensagem(event) {
        event.preventDefault();
        if (state.busy) return;
        if (state.historyLoadPromise)
            await state.historyLoadPromise;
        if (!state.historyLoaded) {
            await iniciarCarregamentoHistorico();
            if (!state.historyLoaded) {
                definirStatus("Não foi possível carregar o histórico. Reabra o chat e tente novamente.");
                return;
            }
        }
        if (state.busy) return;

        const texto = input.value.trim();
        const arquivo = imageInput.files?.[0];
        if (!texto && !arquivo) return;
        if (arquivo) {
            const tipoAceito = ["image/jpeg", "image/png", "image/webp"].includes(arquivo.type);
            const extensaoAceita = /\.(jpe?g|png|webp)$/i.test(arquivo.name);
            if (arquivo.size <= 0 || arquivo.size > 5 * 1024 * 1024 || (!tipoAceito && !extensaoAceita)) {
                atualizarPreviaImagem();
                return;
            }
        }

        const assinatura = assinaturaDaSolicitacao(texto, arquivo);
        if (state.requestSignature !== assinatura || !state.requestId) {
            if (state.pendingUserMessage?.classList.contains("is-pending"))
                state.pendingUserMessage.remove();
            state.requestId = criarRequestId();
            state.requestSignature = assinatura;
            state.pendingUserMessage = null;
        }

        messages.querySelectorAll(".chat-transient-error").forEach(erro => erro.remove());
        messages.querySelector(".chat-suggestions")?.remove();
        if (!state.pendingUserMessage)
            state.pendingUserMessage = adicionarMensagemUsuario(texto, arquivo?.name, state.requestId);

        state.abortController = new AbortController();
        atualizarEstadoEnvio(true);
        mostrarIndicadorPensando();
        definirStatus("O Ollama local está processando a mensagem. Você pode cancelar a qualquer momento.");

        const formData = new FormData();
        formData.append("__RequestVerificationToken", csrfToken);
        formData.append("requestId", state.requestId);
        formData.append("mensagem", texto);
        if (arquivo) formData.append("imagem", arquivo);

        let concluirEnvio;
        const envioAtivo = new Promise(resolve => { concluirEnvio = resolve; });
        state.activeSendPromise = envioAtivo;

        try {
            const response = await fetch(widget.dataset.sendUrl, {
                method: "POST",
                body: formData,
                credentials: "same-origin",
                signal: state.abortController.signal
            });
            const result = await response.json().catch(() => null);
            messages.querySelector('[data-thinking="true"]')?.remove();
            if (!response.ok || !result?.sucesso) {
                const rejeicaoDefinitiva = result?.sucesso === false ||
                    (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429);
                if (rejeicaoDefinitiva) {
                    state.pendingUserMessage?.remove();
                    state.pendingUserMessage = null;
                    adicionarMensagemAssistente(
                        result?.mensagem || `O servidor rejeitou a solicitação (HTTP ${response.status}).`);
                    messages.lastElementChild?.classList.add("chat-transient-error");
                    definirStatus("A solicitação foi rejeitada. Corrija os dados e tente novamente.");
                    return;
                }
                throw new Error(result?.mensagem || `Não foi possível concluir o envio (HTTP ${response.status}).`);
            }

            const falhaRecuperavel = result.resposta?.tipo === "erro";
            if (result.resposta) renderizarMensagem(result.resposta, falhaRecuperavel);
            state.pendingUserMessage?.classList.remove("is-pending");
            if (falhaRecuperavel) {
                definirStatus("O processamento falhou. A mensagem e o anexo continuam disponíveis para uma nova tentativa.");
            } else {
                input.value = "";
                limparAnexo();
                state.requestId = null;
                state.requestSignature = null;
                state.pendingUserMessage = null;
                definirStatus(
                    result.resposta?.tipo === "rascunho" || result.resposta?.tipo === "edicao"
                        ? "Processado localmente · revise os dados e confirme antes de gravar"
                        : "Processado localmente · nenhum lançamento foi gravado");
            }
            irParaOFim();
        } catch (error) {
            messages.querySelector('[data-thinking="true"]')?.remove();
            if (error.name === "AbortError") {
                state.pendingUserMessage?.remove();
                state.pendingUserMessage = null;
                definirStatus("Solicitação cancelada. O texto e a imagem continuam no formulário; envie novamente para retomar.");
            } else {
                adicionarMensagemAssistente(
                    "Não foi possível confirmar se o servidor concluiu o envio. Tente novamente; o mesmo pedido não será duplicado.",
                    true);
                messages.lastElementChild?.classList.add("chat-transient-error");
                definirStatus(String(error.message ?? error));
            }
        } finally {
            state.abortController = null;
            atualizarEstadoEnvio(false);
            if (!panel.hidden) input.focus();
            if (state.activeSendPromise === envioAtivo)
                state.activeSendPromise = null;
            concluirEnvio();
        }
    }

    async function limparHistorico() {
        if (!await confirmarAcao(
            "Limpar histórico",
            "Apagar as mensagens e os rascunhos deste histórico? Esta ação não pode ser desfeita.",
            "Apagar histórico"))
            return;

        const formData = new FormData();
        formData.append("__RequestVerificationToken", csrfToken);
        try {
            const response = await fetch(widget.dataset.clearUrl, { method: "POST", body: formData, credentials: "same-origin" });
            if (!response.ok) throw new Error("Não foi possível limpar o histórico.");
            state.requestId = null;
            state.requestSignature = null;
            state.pendingUserMessage = null;
            state.historyLoaded = false;
            limparAnexo();
            await iniciarCarregamentoHistorico(null, true);
            definirStatus("Histórico limpo.");
        } catch (error) {
            definirStatus(String(error.message ?? error));
        }
    }

    function tratarTeclasDoDocumento(event) {
        if (event.key === "Escape" && !panel.hidden && !confirmationDialog.open) {
            event.preventDefault();
            if (state.busy) cancelarEnvio();
            setOpen(false);
            return;
        }

        if (event.key !== "Tab")
            return;

        if (confirmationDialog.open) {
            const focaveisDoDialogo = Array.from(confirmationDialog.querySelectorAll(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )).filter(elemento => !elemento.hidden && elemento.getClientRects().length > 0);
            if (!focaveisDoDialogo.length) {
                event.preventDefault();
                confirmationDialog.focus();
                return;
            }

            const primeiroDoDialogo = focaveisDoDialogo[0];
            const ultimoDoDialogo = focaveisDoDialogo[focaveisDoDialogo.length - 1];
            if (event.shiftKey && (document.activeElement === primeiroDoDialogo || !confirmationDialog.contains(document.activeElement))) {
                event.preventDefault();
                ultimoDoDialogo.focus();
            } else if (!event.shiftKey && (document.activeElement === ultimoDoDialogo || !confirmationDialog.contains(document.activeElement))) {
                event.preventDefault();
                primeiroDoDialogo.focus();
            }
            return;
        }

        if (panel.hidden || !mobileQuery.matches)
            return;

        const focaveis = Array.from(panel.querySelectorAll(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter(elemento => !elemento.hidden && elemento.getClientRects().length > 0);
        if (!focaveis.length) {
            event.preventDefault();
            panel.focus();
            return;
        }

        const primeiro = focaveis[0];
        const ultimo = focaveis[focaveis.length - 1];
        if (event.shiftKey && (document.activeElement === primeiro || !panel.contains(document.activeElement))) {
            event.preventDefault();
            ultimo.focus();
        } else if (!event.shiftKey && document.activeElement === ultimo) {
            event.preventDefault();
            primeiro.focus();
        }
    }

    document.getElementById("chat-minimize").addEventListener("click", () => setOpen(false));
    launcher.addEventListener("click", () => setOpen(true, true));
    clearButton.addEventListener("click", limparHistorico);
    cancelButton.addEventListener("click", cancelarEnvio);
    loadOlderButton.addEventListener("click", carregarMensagensAntigas);
    imageTrigger.addEventListener("click", () => imageInput.click());
    imageRemoveButton.addEventListener("click", () => {
        limparAnexo();
        definirStatus("Imagem removida do formulário.");
    });
    form.addEventListener("submit", enviarMensagem);
    input.addEventListener("keydown", event => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    imageInput.addEventListener("change", atualizarPreviaImagem);
    document.addEventListener("keydown", tratarTeclasDoDocumento);
    mobileQuery.addEventListener("change", () => {
        panel.setAttribute("aria-modal", String(!panel.hidden && mobileQuery.matches));
    });

    let abrirPreferencialmente = false;
    try {
        abrirPreferencialmente = localStorage.getItem(openStorageKey) === "true";
    } catch {
        abrirPreferencialmente = false;
    }
    setOpen(abrirPreferencialmente, abrirPreferencialmente && mobileQuery.matches, false);
})();
