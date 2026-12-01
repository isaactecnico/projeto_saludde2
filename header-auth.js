import { REMEMBER_SESSION_KEY, supabase } from "./supabase.js";

function createLink(label, href, className) {
    const link = document.createElement("a");
    link.className = className;
    link.href = href;
    link.textContent = label;
    return link;
}

function renderAuthControls(container, user) {
    container.replaceChildren();

    if (!user) {
        container.append(
            createLink("Entrar", "cadastro.html", "auth-link auth-link-login")
        );
        return;
    }

    const profile = document.createElement("div");
    profile.className = "profile-menu-wrap";
    profile.dataset.profileMenu = "";
    profile.dataset.userId = user.id;

    const trigger = document.createElement("button");
    trigger.className = "profile-trigger";
    trigger.type = "button";
    trigger.setAttribute("aria-label", "Abrir perfil da conta");
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");

    const avatar = document.createElement("img");
    avatar.src = "img/user-round.png";
    avatar.alt = "";
    trigger.append(avatar);

    const menu = document.createElement("div");
    menu.className = "profile-dropdown";
    menu.hidden = true;

    const email = document.createElement("p");
    email.className = "profile-email";
    email.textContent = user.email || "E-mail não disponível";
    menu.append(email);

    menu.append(
        createLink("Minha conta", "perfil.html", "profile-account-link")
    );

    const signOutButton = document.createElement("button");
    signOutButton.className = "profile-signout";
    signOutButton.type = "button";
    signOutButton.textContent = "Sair da conta";
    signOutButton.addEventListener("click", async () => {
        signOutButton.disabled = true;
        signOutButton.textContent = "Saindo...";

        try {
            const { error } = await supabase.auth.signOut();
            if (error) throw error;
        } catch (error) {
            console.error("Não foi possível sair da conta:", error);
            signOutButton.disabled = false;
            signOutButton.textContent = "Sair da conta";

            const message = document.createElement("p");
            message.className = "profile-error";
            message.setAttribute("role", "alert");
            message.textContent =
                error.message || "Não foi possível sair da conta.";
            menu.querySelector(".profile-error")?.remove();
            menu.append(message);
        }
    });
    menu.append(signOutButton);

    supabase.rpc("e_administrador")
        .then(({ data, error }) => {
            if (error) {
                console.error("Não foi possível verificar o acesso administrativo:", error);
                return;
            }

            if (data !== true || !profile.isConnected || profile.dataset.userId !== user.id) {
                return;
            }

            const adminLink = createLink(
                "Painel administrativo",
                "admin.html",
                "profile-admin-link"
            );
            menu.insertBefore(adminLink, signOutButton);
        })
        .catch(error => {
            console.error("Erro ao verificar o acesso administrativo:", error);
        });

    trigger.addEventListener("click", () => {
        menu.hidden = !menu.hidden;
        trigger.setAttribute("aria-expanded", String(!menu.hidden));
    });

    profile.append(trigger, menu);
    container.append(profile);
}

function redirectRememberedUser(user) {
    const isAuthPage = ["/cadastro.html", "/cadastro2.html"].some((page) =>
        window.location.pathname.endsWith(page)
    );
    const shouldRedirect =
        user &&
        isAuthPage &&
        localStorage.getItem(REMEMBER_SESSION_KEY) === "true";

    if (!shouldRedirect) return false;

    window.location.replace("index.html?v=20261129.1");
    return true;
}

document.addEventListener("click", (event) => {
    document.querySelectorAll("[data-profile-menu]").forEach((profile) => {
        if (profile.contains(event.target)) return;

        const trigger = profile.querySelector(".profile-trigger");
        const menu = profile.querySelector(".profile-dropdown");
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
    });
});

document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    document.querySelectorAll("[data-profile-menu]").forEach((profile) => {
        profile.querySelector(".profile-dropdown").hidden = true;
        profile
            .querySelector(".profile-trigger")
            .setAttribute("aria-expanded", "false");
    });
});

const authControls = document.querySelectorAll("[data-auth-controls]");
const registrationOptions = Array.from(
    document.querySelectorAll("[data-registration-option], a[href]")
).filter((option) => {
    if (option.hasAttribute("data-registration-option")) return true;
    return new URL(option.href, window.location.href).pathname.endsWith(
        "/cadastro2.html"
    );
});
const registrationOptionDefaults = new Map(
    registrationOptions.map((option) => [
        option,
        {
            href: option.getAttribute("href"),
            label: option.textContent
        }
    ])
);
let receivedAuthEvent = false;

function updateRegistrationOptions(user) {
    registrationOptions.forEach((link) => {
        const defaults = registrationOptionDefaults.get(link);
        const authenticatedHref = link.dataset.authenticatedHref;

        if (user && authenticatedHref) {
            link.href = authenticatedHref;
            link.textContent = link.dataset.authenticatedLabel || defaults.label;
            link.hidden = false;
            return;
        }

        link.href = defaults.href;
        link.textContent = defaults.label;
        link.hidden = Boolean(user);
    });
}

registrationOptions.forEach((link) => {
    link.hidden = true;
});

const {
    data: { subscription }
} = supabase.auth.onAuthStateChange((event, session) => {
    receivedAuthEvent = true;

    if (event === "SIGNED_OUT") {
        window.location.replace("cadastro.html");
        return;
    }

    const user = session?.user || null;

    if (redirectRememberedUser(user)) return;

    updateRegistrationOptions(user);
    authControls.forEach((container) => {
        renderAuthControls(container, user);
    });
});

supabase.auth.getSession()
    .then(({ data, error }) => {
        if (error) throw error;
        if (receivedAuthEvent) return;

        const user = data.session?.user || null;
        if (redirectRememberedUser(user)) return;

        updateRegistrationOptions(user);
        authControls.forEach((container) => {
            renderAuthControls(container, user);
        });
    })
    .catch((error) => {
        console.error("Não foi possível verificar a sessão:", error);
        updateRegistrationOptions(null);
    });

window.addEventListener("pagehide", () => subscription.unsubscribe(), {
    once: true
});
