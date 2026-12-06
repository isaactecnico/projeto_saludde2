import { supabase } from "./supabase.js";

const pendingMessageKey = "saude_tiradentes_mensagem_inicial";
const chatEntries = document.querySelectorAll("[data-chat-entry]");
const starterForm = document.getElementById("home-chat-starter");
const starterInput = document.getElementById("home-chat-message");
const starterStatus = document.getElementById("home-chat-starter-status");
const starterSubmit = starterForm.querySelector('button[type="submit"]');

let historyRequestId = 0;
let pendingRedirectStarted = false;

function showStarterStatus(message, isError = false) {
    starterStatus.textContent = message;
    starterStatus.classList.toggle("feedback-error", isError);
}

function updateChatEntryLabels(user, hasHistory, historyKnown = true) {
    const isAuthenticated = Boolean(user);

    chatEntries.forEach(link => {
        const label = isAuthenticated && hasHistory
            ? link.dataset.chatLabelHistory
            : link.dataset.chatLabelFirst;

        if (link.hasAttribute("data-authenticated-label")) {
            link.dataset.authenticatedLabel = label;
        }

        if (isAuthenticated) {
            const hideWhenAuthenticated = link.dataset.chatHideAuthenticated;
            link.hidden = hideWhenAuthenticated === "always" ||
                (hideWhenAuthenticated === "without-history" &&
                    (!historyKnown || !hasHistory));
        } else if (!link.hasAttribute("data-authenticated-href")) {
            link.hidden = false;
        }

        const labelElement = link.querySelector("[data-chat-entry-label]");
        if (labelElement) {
            labelElement.textContent = label;
        } else {
            link.textContent = label;
        }
    });
}

function readPendingMessage() {
    try {
        return sessionStorage.getItem(pendingMessageKey);
    } catch (error) {
        console.error("Não foi possível recuperar a mensagem pendente:", error);
        showStarterStatus(
            "Não foi possível recuperar sua mensagem. Tente escrevê-la novamente.",
            true
        );
        return null;
    }
}

function openPendingMessage(session) {
    if (!session?.user || pendingRedirectStarted) return;

    const pendingMessage = readPendingMessage();
    if (!pendingMessage) return;

    pendingRedirectStarted = true;
    window.location.replace("chat.html");
}

async function updateHomeChat(session) {
    const requestId = ++historyRequestId;
    const user = session?.user;

    starterForm.hidden = !user;

    if (!user) {
        updateChatEntryLabels(null, false);
        return;
    }

    chatEntries.forEach(link => {
        if (link.dataset.chatHideAuthenticated === "without-history") {
            link.hidden = true;
        }
    });

    const { data, error } = await supabase
        .from("conversas")
        .select("id")
        .eq("usuario_id", user.id)
        .limit(1)
        .maybeSingle();

    if (requestId !== historyRequestId) return;

    if (error) {
        console.error("Não foi possível verificar o histórico do chat:", error);
        updateChatEntryLabels(user, false, false);
        return;
    }

    updateChatEntryLabels(user, Boolean(data));
}

starterForm.addEventListener("submit", async event => {
    event.preventDefault();

    const message = starterInput.value.trim();
    if (starterSubmit.disabled) return;
    if (!message) {
        showStarterStatus("Escreva uma mensagem para começar.", true);
        starterInput.focus();
        return;
    }

    starterSubmit.disabled = true;
    showStarterStatus("Preparando sua conversa...");

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) {
            throw new Error("Entre na sua conta para iniciar uma conversa.");
        }

        sessionStorage.setItem(pendingMessageKey, message);
        window.location.href = "chat.html";
    } catch (error) {
        console.error("Não foi possível iniciar a conversa:", error);
        showStarterStatus(
            error.message || "Não foi possível iniciar sua conversa. Tente novamente.",
            true
        );
        starterSubmit.disabled = false;
    }
});

const {
    data: { subscription }
} = supabase.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => {
        updateHomeChat(session)
            .then(() => openPendingMessage(session))
            .catch(error => {
                console.error("Não foi possível atualizar o acesso ao chat:", error);
                showStarterStatus("Não foi possível verificar sua conta.", true);
            });
    }, 0);
});

supabase.auth.getSession()
    .then(async ({ data, error }) => {
        if (error) throw error;

        await updateHomeChat(data.session);
        await openPendingMessage(data.session);
    })
    .catch(error => {
        console.error("Não foi possível verificar a sessão na página inicial:", error);
        showStarterStatus("Não foi possível verificar sua conta. Tente novamente.", true);
    });

window.addEventListener("pagehide", () => subscription.unsubscribe(), {
    once: true
});
