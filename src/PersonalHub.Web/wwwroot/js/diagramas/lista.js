(() => {
    const dialogo = document.getElementById("diagrama-excluir-dialogo");
    const mensagem = document.getElementById("diagrama-excluir-mensagem");
    let formularioSelecionado;

    document.querySelectorAll(".diagram-delete-form").forEach((form) => {
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            formularioSelecionado = form;
            mensagem.textContent = `O diagrama “${form.dataset.diagramTitle}” será removido permanentemente.`;
            dialogo.returnValue = "";
            dialogo.showModal();
        });
    });

    dialogo.addEventListener("close", () => {
        if (dialogo.returnValue === "excluir") {
            formularioSelecionado?.submit();
        }
        formularioSelecionado = null;
    });
})();
