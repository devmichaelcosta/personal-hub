import test from "node:test";
import assert from "node:assert/strict";
import { CoordenadorSalvamento } from "../../src/PersonalHub.Web/wwwroot/js/diagramas/salvamento.mjs";

test("salva a revisão atual e permite tentar novamente após falha", async (context) => {
    const respostas = [];
    const status = [];
    const fetchOriginal = globalThis.fetch;
    context.after(() => {
        globalThis.fetch = fetchOriginal;
    });

    globalThis.fetch = async (_url, configuracao) => {
        respostas.push(configuracao);
        if (respostas.length === 1) {
            return { ok: false, json: async () => ({ erro: "Falha simulada" }) };
        }
        return { ok: true, json: async () => ({}) };
    };

    const salvamento = new CoordenadorSalvamento({
        url: "/diagramas/salvar",
        token: "csrf",
        obterDados: () => ({ titulo: "Diagrama", dadosJson: "{\"version\":1,\"cells\":[]}" }),
        atualizarStatus: (texto, classe) => status.push({ texto, classe })
    });

    salvamento.marcarAlteracao();
    await salvamento.salvarAgora();
    assert.equal(status.at(-1).texto, "Falha simulada");
    assert.equal(salvamento.possuiAlteracoesPendentes, true);

    await salvamento.salvarAgora();
    assert.equal(status.at(-1).texto, "Todas as alterações salvas");
    assert.equal(salvamento.possuiAlteracoesPendentes, false);
    assert.equal(respostas.length, 2);
    assert.match(respostas[1].body, /__RequestVerificationToken=csrf/);
});
