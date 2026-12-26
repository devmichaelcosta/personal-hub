export function obterPaletaTema() {
    if (document.documentElement.dataset.theme === "light") {
        return {
            fundo: "#ffffff",
            borda: "#008d55",
            faixa: "#e4eee9",
            fluxo: "#ffffff",
            texto: "#12201a",
            inicio: "#ffffff"
        };
    }

    return {
        fundo: "#102019",
        borda: "#00d98b",
        faixa: "#173329",
        fluxo: "#ffffff",
        texto: "#f1f5f3",
        inicio: "#062016"
    };
}

export function normalizarCor(cor, alternativa) {
    return /^#[0-9a-f]{6}$/i.test(cor ?? "") ? cor : alternativa;
}
