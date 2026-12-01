(() => {
    const menuToggle = document.querySelector("[data-site-menu-toggle]");
    const navigationMenu = document.querySelector("[data-site-navigation-menu]");

    if (menuToggle && navigationMenu) {
        function setMenuOpen(open, restoreFocus = false) {
            navigationMenu.hidden = !open;
            menuToggle.setAttribute("aria-expanded", String(open));
            menuToggle.setAttribute(
                "aria-label",
                open ? "Fechar menu de navegação" : "Abrir menu de navegação"
            );

            if (open) {
                navigationMenu.querySelector("a")?.focus();
            } else if (restoreFocus) {
                menuToggle.focus();
            }
        }

        menuToggle.addEventListener("click", () => {
            setMenuOpen(menuToggle.getAttribute("aria-expanded") !== "true");
        });

        navigationMenu.addEventListener("click", event => {
            if (event.target instanceof Element && event.target.closest("a")) {
                setMenuOpen(false);
            }
        });

        document.addEventListener("click", event => {
            if (
                menuToggle.getAttribute("aria-expanded") !== "true" ||
                menuToggle.contains(event.target) ||
                navigationMenu.contains(event.target)
            ) {
                return;
            }

            setMenuOpen(false);
        });

        document.addEventListener("keydown", event => {
            if (
                event.key === "Escape" &&
                menuToggle.getAttribute("aria-expanded") === "true"
            ) {
                setMenuOpen(false, true);
            }
        });
    }
})();
