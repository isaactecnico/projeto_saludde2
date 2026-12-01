const overlay = document.createElement("div");
overlay.className = "site-transition-overlay";
overlay.setAttribute("aria-hidden", "true");

const loader = document.createElement("div");
loader.className = "site-transition-loader";
loader.setAttribute("role", "status");

const spinner = document.createElement("span");
spinner.className = "site-transition-spinner";
spinner.setAttribute("aria-hidden", "true");

const label = document.createElement("span");
label.textContent = "Carregando página...";

loader.append(spinner, label);
overlay.append(loader);
document.body.append(overlay);

let navigationStarted = false;

document.addEventListener("click", event => {
    if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
    ) {
        return;
    }

    const link = event.target.closest("a[href]");

    if (
        !link ||
        link.target ||
        link.hasAttribute("download") ||
        link.dataset.noTransition !== undefined
    ) {
        return;
    }

    const destination = new URL(link.href, window.location.href);

    if (
        destination.origin !== window.location.origin ||
        destination.pathname === window.location.pathname &&
            destination.search === window.location.search &&
            destination.hash
    ) {
        return;
    }

    event.preventDefault();

    if (navigationStarted) return;
    navigationStarted = true;
    overlay.classList.add("is-active");
    overlay.setAttribute("aria-hidden", "false");

    window.setTimeout(() => {
        window.location.assign(destination.href);
    }, 220);
});
