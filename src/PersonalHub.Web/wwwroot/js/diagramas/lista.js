(() => {
    document.querySelectorAll(".diagram-delete-form").forEach((form) => {
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const nome = form.dataset.diagramTitle || "este diagrama";

            Swal.fire({
                title: "Excluir diagrama?",
                text: `O diagrama “${nome}” será removido permanentemente.`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: "Excluir",
                cancelButtonText: "Cancelar",
                customClass: {
                    confirmButton: "btn btn-danger",
                    cancelButton: "btn btn-outline-secondary"
                },
                buttonsStyling: false
            }).then((resultado) => {
                if (resultado.isConfirmed) {
                    form.submit();
                }
            });
        });
    });
})();
