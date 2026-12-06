import Tags from "/lib/bootstrap5-tags/tags.min.js";

export default class Despesa
{
    constructor() {
        
    }

    iniciarEventos() {
        console.log("Despesa.iniciarEventos");

        let qtdParcelasEl = $("#QtdParcelas");
        let valorEl = $("#ValorParcela");
        let totalEl = $("#Total");

        valorEl
            .off("input.valorPtBr")
            .on("input.valorPtBr", function () {
                let valor = this.value
                    .replace(/\./g, ",")
                    .replace(/[^0-9,]/g, "");
                const primeiraVirgula = valor.indexOf(",");

                if (primeiraVirgula >= 0) {
                    valor = valor.substring(0, primeiraVirgula + 1)
                        + valor.substring(primeiraVirgula + 1).replace(/,/g, "");
                }

                if (this.value !== valor) {
                    this.value = valor;
                }
            });

        const atualizarTipoCadastro = function () {
            const tipo = parseInt($("[name=Tipo]:checked").val(), 10);
            const parcelado = tipo === 0;
            const gerarVarias = tipo === 1;
            const recorrente = tipo === 2;
            const cartao = tipo === 3;
            $("#itens-cartao").toggleClass("visually-hidden", !cartao);
            $("#total-fatura-cartao").toggleClass("visually-hidden", !cartao);
            $("#usuarios-envolvidos-normal").toggleClass("visually-hidden", cartao);
            $("#ValorParcela").closest(".col-md-6").toggleClass("visually-hidden", cartao);
            if (cartao) {
                valorEl.rules("remove", "greaterThanZero");
                $("#UsuariosEnvolvidos").rules("remove", "required");
            } else {
                valorEl.rules("add", { greaterThanZero: true });
                $("#UsuariosEnvolvidos").rules("add", { required: true, messages: { required: "Selecione ao menos um usuário" } });
            }

            if (parcelado) {
                $("#campos-tipo-gerar-varias").addClass("visually-hidden");
                qtdParcelasEl.val(1).prop("disabled", false);
            } else if (gerarVarias) {
                $("#campos-tipo-gerar-varias").removeClass("visually-hidden");
                qtdParcelasEl.val(1).prop("disabled", true);
            } else if (recorrente || cartao) {
                $("#campos-tipo-gerar-varias").addClass("visually-hidden");
                qtdParcelasEl.val(0).prop("disabled", true);
            }

            $("#campo-qtd-parcelas, #campo-total-despesa").toggleClass("visually-hidden", recorrente || cartao);
            $("#label-valor-despesa").text(parcelado ? "Valor parcela" : "Valor mensal");
        };

        $("[name=Tipo]").off("change.tipoCadastro").on("change.tipoCadastro", atualizarTipoCadastro);
        atualizarTipoCadastro();

        const atualizarTotalCartao = function () {
            const total = $("#lista-itens-cartao .item-cartao-valor").toArray()
                .reduce((soma, campo) => soma + (parseFloat(campo.value) || 0), 0);
            $("#total-itens-cartao").text(new Intl.NumberFormat("pt-BR", {
                style: "currency",
                currency: "BRL"
            }).format(total));
        };

        $("#adicionar-item-cartao").off("click").on("click", function () {
            const index = $("#lista-itens-cartao .item-cartao").length;
            const linha = $(`<div class="item-cartao row g-2 mb-2">
                <div class="col"><input class="form-control" name="ItensCartao[${index}].Titulo" aria-label="Título do item" placeholder="Título" required></div>
                <div class="col"><input class="form-control item-cartao-valor" name="ItensCartao[${index}].Valor" aria-label="Valor do item" type="number" min="0.01" step="0.01" required></div>
                <div class="col"><select class="form-select" name="ItensCartao[${index}].UsuarioId" aria-label="Responsável pelo item" required></select></div>
                <div class="col-auto"><button type="button" class="btn btn-sm btn-outline-danger btn-icon remover-item-cartao" title="Remover item da fatura" aria-label="Remover item da fatura"><i class="fa fa-trash" aria-hidden="true"></i></button></div>
            </div>`);
            $("#UsuariosEnvolvidos option").each((_, option) => linha.find("select").append($('<option></option>').val(option.value).text(option.text)));
            $("#lista-itens-cartao").append(linha);
            linha.find("select").val($("#UsuariosEnvolvidos").data("default-user"));
            atualizarTotalCartao();
        });
        $("#lista-itens-cartao").off("input.totalCartao change.totalCartao", ".item-cartao-valor")
            .on("input.totalCartao change.totalCartao", ".item-cartao-valor", atualizarTotalCartao);
        $(document).off("click.removerCartao").on("click.removerCartao", ".remover-item-cartao", function () {
            $(this).closest(".item-cartao").remove();
            $("#lista-itens-cartao .item-cartao").each(function (index) { $(this).find("[name]").each(function () { this.name = this.name.replace(/ItensCartao\[\d+\]/, `ItensCartao[${index}]`); }); });
            atualizarTotalCartao();
        });

        if (parseInt($('[name=Tipo]:checked').val(), 10) === 3 && !$("#lista-itens-cartao .item-cartao").length) {
            $("#adicionar-item-cartao").trigger("click");
        } else {
            atualizarTotalCartao();
        }

        $(".campos-calculadores-total")
            .off("input.calculadorTotal change.calculadorTotal")
            .on("input.calculadorTotal change.calculadorTotal", function () {
            let qtd = parseFloat(String(qtdParcelasEl.val()).replace(",", "."));
            let valor = parseFloat(String(valorEl.val()).replace(",", "."));
            let existemNumerosInvalidos = isNaN(qtd) || isNaN(valor);

            if (!existemNumerosInvalidos) {
                let total = qtd * valor;
                totalEl.val(total);
            } else
                totalEl.val("0");
        });

        valorEl.trigger('change');
        if (parseInt($('[name=Tipo]:checked').val(), 10) !== 3) valorEl.rules("add", { greaterThanZero: true });

        qtdParcelasEl.rules("add", { greaterThanZero: true });

        if (parseInt($('[name=Tipo]:checked').val(), 10) !== 3) $("#UsuariosEnvolvidos").rules("add", {
            required: true, messages: { required: "Selecione ao menos um usuário" }
        });

        Tags.init("select[id=Tags]");

        $("#Tags").parent().find("input").blur(function () {
            var valorInformado = $("#Tags").parent().find("input").val();
            let podeAdicionar = valorInformado !== '' && !tagExiste(valorInformado)

            if (podeAdicionar) {
                let spanItem = $(`<span class="badge me-2 bg-primary" data-value="${valorInformado}"/>`);
                let buttonEl = $('<button type="button" style="font-size:0.65em" class="me-2 btn-close btn-close-white" aria-label="Clear"/>');
                buttonEl.click(function () {
                    let valor = $(this).parent().data('value');
                    removerSelectOptionTag(valor);
                    $(this).parent().remove();
                });
                spanItem.html(buttonEl);
                spanItem.append(valorInformado);

                let htmlOption = `<option value="${valorInformado}" data-value="${valorInformado}" selected="selected">${valorInformado}</option>`;

                $("#Tags").append(htmlOption);
                $(".form-control.dropdown > div input").val('');
                $(".form-control.dropdown > div input").before(spanItem);
            }
        });

        let btnCadastrarDespesaModal = $("#btn-cadastrar-despesa-modal");
        if (btnCadastrarDespesaModal.length > 0) {
            btnCadastrarDespesaModal.unbind('click');
            btnCadastrarDespesaModal.click(function () {
                let isValid = $("#form-cadastro").validate().form();
                if (isValid) {
                    $.post("/Despesas/Cadastrar", $("#form-cadastro").serialize(), function (data) {
                        if (data.sucesso) {
                            despesasModulo.listarDespesasDashboard();
                            $.sidebar.fnFechar();
                            window.exibirToastRetorno({
                                text: "Despesa cadastrada com sucesso.",
                                icon: "success"
                            });
                        }
                    });
                }

                return false;
            });
        }

        let btnAtualizarDespesaEl = $("#btn-atualizar-despesa");
        if (btnAtualizarDespesaEl.length > 0) {
            btnAtualizarDespesaEl.unbind('click');
            btnAtualizarDespesaEl.click(function () {
                let isValid = $("#form-dados-despesa").validate().form();
                if (isValid) {
                    $.post("/Despesas/EdicaoModal", $("#form-dados-despesa").serialize(), function (data) {
                        if (data.sucesso) {
                            despesasModulo.listarDespesasDashboard();
                            $.sidebar.fnFechar();
                        } else {
                            window.exibirToastRetorno({
                                text: data.erro || "Não foi possível atualizar a despesa.",
                                icon: "error"
                            });
                        }
                    });
                }

                return false;
            });
        }
    }

    listarDespesasDashboard() {
        const campoAtivo = document.activeElement;
        const restaurarBusca = campoAtivo && campoAtivo.id === "Pesquisa";
        const selecaoBusca = restaurarBusca
            ? {
                inicio: campoAtivo.selectionStart,
                fim: campoAtivo.selectionEnd
            }
            : null;
        let dados = $("#dashboard-filtros").serialize();

        $.get("/Home/ObterDashboardDetails", dados, function (dashboardDetailsHtml) {
            if ($.fn.DataTable && $.fn.DataTable.isDataTable("#tb-despesas")) {
                $("#tb-despesas").DataTable().destroy();
            }
            $("#dashboard-details").html(dashboardDetailsHtml);
            dashboardModulo.iniciarEventos();

            if (restaurarBusca) {
                const pesquisa = document.querySelector("#Pesquisa");
                pesquisa?.focus();

                if (pesquisa && selecaoBusca && typeof pesquisa.setSelectionRange === "function") {
                    pesquisa.setSelectionRange(selecaoBusca.inicio, selecaoBusca.fim);
                }
            }
        });
    }
}

function tagExiste(valor) {
    //console.log($(".badge[data-value='" + valor + "']"))
    return $(".badge[data-value='" + valor + "']").length > 0;
}

function removerSelectOptionTag(valor) {
    //console.log(valor)
    $("#Tags option[value='" + valor + "']").remove();
}
