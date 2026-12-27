import test from "node:test";
import assert from "node:assert/strict";
import { HistoricoDocumento } from "../../src/PersonalHub.Web/wwwroot/js/diagramas/historico.mjs";

test("desfaz e refaz estados sem gravar estados repetidos", () => {
    const mudancas = [];
    const historico = new HistoricoDocumento("original", (estado) => mudancas.push(estado));

    assert.equal(historico.registrar("original"), false);
    assert.equal(historico.registrar("alterado"), true);
    assert.equal(historico.podeDesfazer, true);
    assert.equal(historico.desfazer(), true);
    assert.equal(historico.estadoAtual, "original");
    assert.equal(historico.refazer(), true);
    assert.equal(historico.estadoAtual, "alterado");
    assert.equal(mudancas.at(-1).podeRefazer, false);
});
