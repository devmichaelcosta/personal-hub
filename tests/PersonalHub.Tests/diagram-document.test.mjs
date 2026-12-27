import test from "node:test";
import assert from "node:assert/strict";
import {
    ModeloDiagrama,
    criarDocumento,
    criarFluxo,
    criarNo,
    serializarDocumento,
    validarDocumento
} from "../../src/PersonalHub.Web/wwwroot/js/diagramas/documento.mjs";
import { calcularPontosFluxo } from "../../src/PersonalHub.Web/wwwroot/js/diagramas/renderizador-svg.mjs";
import { TIPO_ARQUITETURA } from "../../src/PersonalHub.Web/wwwroot/js/diagramas/tipos-diagrama.mjs";
import {
    calcularRedimensionamentoAgrupador,
    calcularRedimensionamentoLinha,
    calcularRotacaoLinha
} from "../../src/PersonalHub.Web/wwwroot/js/diagramas/interacoes-canvas.mjs";

const paleta = {
    fundo: "#102019",
    borda: "#00d98b",
    faixa: "#173329",
    fluxo: "#ffffff",
    texto: "#f1f5f3"
};

test("carrega e serializa o formato v1 sem perder cores, coordenadas ou vértices", () => {
    const original = {
        version: 1,
        cells: [
            {
                id: "acao-a",
                type: "action",
                x: 145,
                y: 275,
                width: 164,
                height: 72,
                label: "Cor personalizada",
                usesDefaultColors: false,
                fill: "#123456",
                stroke: "#654321"
            },
            {
                id: "acao-b",
                type: "action",
                x: 390,
                y: 275,
                width: 164,
                height: 72,
                label: "Destino",
                usesDefaultColors: true,
                fill: "#102019",
                stroke: "#00d98b"
            },
            {
                id: "fluxo-a",
                type: "flow",
                sourceId: "acao-a",
                targetId: "acao-b",
                label: "[sim]",
                usesDefaultColors: false,
                stroke: "#abcdef",
                vertices: [{ x: 320, y: 225 }]
            }
        ]
    };

    const documento = criarDocumento(JSON.stringify(original));

    assert.deepEqual(documento, original);
    assert.deepEqual(JSON.parse(serializarDocumento(documento)), original);
});

test("modelo move nós, cria conexões elegíveis e remove conexões do nó removido", () => {
    const documento = criarDocumento();
    const modelo = new ModeloDiagrama(documento);
    modelo.adicionar({
        id: "acao-a", type: "action", x: 10, y: 20, width: 164, height: 72,
        label: "Origem", usesDefaultColors: true, fill: paleta.fundo, stroke: paleta.borda
    });
    modelo.adicionar({
        id: "acao-b", type: "action", x: 240, y: 20, width: 164, height: 72,
        label: "Destino", usesDefaultColors: true, fill: paleta.fundo, stroke: paleta.borda
    });

    assert.equal(modelo.mover("acao-a", 35, 45), true);
    assert.deepEqual({ x: modelo.obter("acao-a").x, y: modelo.obter("acao-a").y }, { x: 35, y: 45 });
    assert.ok(modelo.conectar("acao-a", "acao-b", paleta));
    assert.equal(modelo.conectar("acao-a", "acao-a", paleta), null);
    assert.equal(validarDocumento(modelo.documento), true);

    modelo.remover("acao-a");
    assert.equal(modelo.celulas.length, 1);
    assert.equal(modelo.celulas[0].id, "acao-b");
});

test("rejeita referências quebradas e conexões com swimlanes", () => {
    const documento = {
        version: 1,
        cells: [
            {
                id: "faixa-a", type: "lane", x: 0, y: 0, width: 390, height: 220,
                label: "Equipe", fill: paleta.faixa, stroke: paleta.borda
            },
            {
                id: "acao-a", type: "action", x: 40, y: 40, width: 164, height: 72,
                label: "Ação", fill: paleta.fundo, stroke: paleta.borda
            },
            {
                id: "fluxo-a", type: "flow", sourceId: "faixa-a", targetId: "acao-a",
                label: "", stroke: paleta.fluxo, vertices: []
            }
        ]
    };

    assert.equal(validarDocumento(documento), false);
});

test("reconhece cores padrão em documentos antigos sem alterar células pelo getter", () => {
    const modelo = new ModeloDiagrama(criarDocumento(JSON.stringify({
        version: 1,
        cells: [{
            id: "acao-antiga", type: "action", x: 1, y: 2, width: 164, height: 72,
            label: "Legado", fill: "#102019", stroke: "#00d98b"
        }]
    })));

    assert.equal(modelo.obter("acao-antiga").usesDefaultColors, true);
    modelo.obter("acao-antiga").x = 999;
    assert.equal(modelo.celulas[0].x, 1);
});

test("usa fluxo branco por padrão e preserva estilos independentes de borda e label", () => {
    const fluxo = criarFluxo("origem", "destino", paleta, { id: "fluxo-preto" });
    assert.equal(fluxo.stroke, "#ffffff");
    assert.equal(fluxo.usesDefaultStroke, true);

    const modelo = new ModeloDiagrama(criarDocumento(JSON.stringify({
        version: 1,
        cells: [{
            id: "acao-cor", type: "action", x: 1, y: 2, width: 164, height: 72,
            usesDefaultFill: true, usesDefaultStroke: false, usesDefaultLabelColor: false,
            fill: "#102019", stroke: "#ff8800", labelColor: "#ffffff"
        }]
    })));

    assert.equal(modelo.obter("acao-cor").usesDefaultFill, true);
    assert.equal(modelo.obter("acao-cor").usesDefaultStroke, false);
    assert.equal(modelo.obter("acao-cor").stroke, "#ff8800");
    assert.equal(modelo.obter("acao-cor").labelColor, "#ffffff");
});

test("recalcula as extremidades da seta na borda dos elementos movidos", () => {
    const origem = { x: 0, y: 0, width: 100, height: 50 };
    const destino = { x: 200, y: 0, width: 100, height: 50 };
    let pontos = calcularPontosFluxo(origem, destino, []);
    assert.deepEqual(pontos, [{ x: 100, y: 25 }, { x: 200, y: 25 }]);

    destino.x = 250;
    pontos = calcularPontosFluxo(origem, destino, []);
    assert.deepEqual(pontos, [{ x: 100, y: 25 }, { x: 250, y: 25 }]);
});

test("restaura um documento de arquitetura e trata a área de agrupamento como visual", () => {
    const modelo = new ModeloDiagrama(criarDocumento(), TIPO_ARQUITETURA);
    const grupo = criarNo("group", 0, 0, paleta, { tipoDiagrama: TIPO_ARQUITETURA });
    const cliente = criarNo("client", 40, 80, paleta, { tipoDiagrama: TIPO_ARQUITETURA });
    const api = criarNo("service", 250, 80, paleta, { tipoDiagrama: TIPO_ARQUITETURA });
    [grupo, cliente, api].forEach((no) => modelo.adicionar(no));

    assert.equal(modelo.conectar(cliente.id, grupo.id, paleta), null);
    const conexao = modelo.conectar(cliente.id, api.id, paleta);
    assert.ok(conexao);
    modelo.atualizar(conexao.id, { label: "HTTPS" });

    const salvo = criarDocumento(serializarDocumento(modelo.documento));
    assert.equal(validarDocumento(salvo), false);
    modelo.mover(grupo.id, 20, 20);
    assert.equal(modelo.obter(cliente.id).x, 40);
    modelo.substituir(salvo);
    assert.equal(modelo.obter(grupo.id).x, 0);
    assert.equal(modelo.obter(conexao.id).label, "HTTPS");
});

test("usa a borda circular para a conexão de um início redimensionado", () => {
    const inicio = { type: "initial", x: 0, y: 0, width: 150, height: 48 };
    const destino = { type: "action", x: 200, y: 0, width: 100, height: 48 };

    assert.deepEqual(calcularPontosFluxo(inicio, destino, []), [{ x: 97, y: 24 }, { x: 200, y: 24 }]);
});

test("redimensiona agrupadores pelas oito alças mantendo fixo o lado oposto", () => {
    const original = { x: 100, y: 80, width: 240, height: 160 };
    const esperado = [
        ["e", 40, 0, { x: 100, y: 80, width: 280, height: 160 }],
        ["w", -40, 0, { x: 60, y: 80, width: 280, height: 160 }],
        ["s", 0, 40, { x: 100, y: 80, width: 240, height: 200 }],
        ["n", 0, -40, { x: 100, y: 40, width: 240, height: 200 }],
        ["se", 40, 40, { x: 100, y: 80, width: 280, height: 200 }],
        ["sw", -40, 40, { x: 60, y: 80, width: 280, height: 200 }],
        ["ne", 40, -40, { x: 100, y: 40, width: 280, height: 200 }],
        ["nw", -40, -40, { x: 60, y: 40, width: 280, height: 200 }]
    ];

    for (const [alca, dx, dy, dimensoes] of esperado) {
        assert.deepEqual(calcularRedimensionamentoAgrupador(original, alca, dx, dy), dimensoes, alca);
    }
});

test("limita o tamanho mínimo do agrupador sem deslocar a borda oposta", () => {
    const original = { x: 100, y: 80, width: 240, height: 160 };

    assert.deepEqual(
        calcularRedimensionamentoAgrupador(original, "nw", 500, 500),
        { x: 220, y: 140, width: 120, height: 100 }
    );
});

test("cria texto e linha como elementos editáveis sem permitir conexões por eles", () => {
    const modelo = new ModeloDiagrama(criarDocumento(), TIPO_ARQUITETURA);
    const texto = criarNo("text", 30, 40, paleta, {
        tipoDiagrama: TIPO_ARQUITETURA,
        label: "API pública",
        fontSize: 24
    });
    const linha = criarNo("line", 30, 100, paleta, {
        tipoDiagrama: TIPO_ARQUITETURA,
        stroke: "#123456",
        strokeWidth: 5,
        rotation: 45
    });
    const servico = criarNo("service", 260, 40, paleta, { tipoDiagrama: TIPO_ARQUITETURA });
    [texto, linha, servico].forEach((no) => modelo.adicionar(no));

    assert.equal(modelo.conectar(texto.id, servico.id, paleta), null);
    assert.equal(modelo.conectar(linha.id, servico.id, paleta), null);
    assert.deepEqual(
        JSON.parse(serializarDocumento(modelo.documento)).cells.slice(0, 2).map((celula) => ({
            type: celula.type,
            label: celula.label,
            fontSize: celula.fontSize,
            stroke: celula.stroke,
            strokeWidth: celula.strokeWidth,
            rotation: celula.rotation
        })),
        [
            { type: "text", label: "API pública", fontSize: 24, stroke: paleta.borda, strokeWidth: undefined, rotation: undefined },
            { type: "line", label: "", fontSize: undefined, stroke: "#123456", strokeWidth: 5, rotation: 45 }
        ]
    );
});

test("altera o comprimento da linha pela ponta sem mover a outra extremidade", () => {
    const linha = { x: 0, y: 0, width: 100, height: 24, rotation: 0 };

    assert.deepEqual(
        calcularRedimensionamentoLinha(linha, "end", { x: 160, y: 12 }),
        { x: 0, y: 0, width: 160, height: 24, rotation: 0 }
    );
});

test("preserva a inclinação ao aumentar uma linha rotacionada", () => {
    const linha = { x: 0, y: 0, width: 100, height: 24, rotation: 90 };

    assert.deepEqual(
        calcularRedimensionamentoLinha(linha, "end", { x: 50, y: 92 }),
        { x: -15, y: 15, width: 130, height: 24, rotation: 90 }
    );
});

test("calcula rotação ao arrastar a alça em torno do centro", () => {
    const linha = { x: 0, y: 0, width: 100, height: 24, rotation: 0 };

    assert.equal(
        calcularRotacaoLinha(linha, { x: 50, y: -18 }, { x: 80, y: 12 }),
        90
    );
});
