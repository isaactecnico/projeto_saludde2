
import { supabase } from "./supabase.js";
import { registrarFeedback } from "./feedback.js";

const messages = document.getElementById("messages");
const input = document.getElementById("input");
const sendButton = document.querySelector(".chat-input button");
const chatForm = document.getElementById("chat-form");
const conversationList = document.getElementById("conversation-list");
const chatContainer = document.querySelector(".chat-container");
const historyToggle = document.getElementById("history-toggle");
const historyClose = document.getElementById("history-close");
const historyMediaQuery = window.matchMedia("(max-width: 1000px)");
const pendingMessageKey = "saude_tiradentes_mensagem_inicial";

let isSending = false;
let pendingMessageStarted = false;
let conversaId = null;
let usuarioIdAtual = null;
let historyRequestId = 0;
let mensagensUsuarioNaConversa = 0;
const feedbackSolicitadoPara = new Set();

function setHistoryOpen(open) {
    chatContainer.classList.toggle("history-open", open);
    chatContainer.classList.toggle("history-collapsed", !open);
    historyToggle.setAttribute("aria-expanded", String(open));
    historyToggle.textContent = open ? "Fechar histórico" : "Histórico";
}

historyToggle.addEventListener("click", () => {
    setHistoryOpen(historyToggle.getAttribute("aria-expanded") !== "true");
});
historyClose.addEventListener("click", () => setHistoryOpen(false));

setHistoryOpen(!historyMediaQuery.matches);
historyMediaQuery.addEventListener("change", event => {
    setHistoryOpen(!event.matches);
});

function addMessage(text, type) {
    const message = document.createElement("div");

    message.className = `message ${type}`;
    message.textContent = text;

    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;

    return message;
}

function addSources(fontes, messageElement) {
    if (!Array.isArray(fontes) || fontes.length === 0) {
        return;
    }

    const fontesValidas = fontes.filter(fonte => {
        if (
            typeof fonte.titulo !== "string" ||
            typeof fonte.url !== "string"
        ) {
            return false;
        }

        try {
            const url = new URL(fonte.url);

            return url.protocol === "https:";
        } catch {
            return false;
        }
    });

    if (fontesValidas.length === 0) {
        return;
    }

    const container = document.createElement("div");
    container.className = "fontes-resposta";

    const titulo = document.createElement("strong");
    titulo.textContent = "Fontes consultadas";

    const lista = document.createElement("ul");

    fontesValidas.forEach(fonte => {
        const item = document.createElement("li");
        const link = document.createElement("a");

        link.href = fonte.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = fonte.titulo;

        item.appendChild(link);
        lista.appendChild(item);
    });

    container.appendChild(titulo);
    container.appendChild(lista);

    messageElement.appendChild(container);

    messages.scrollTop = messages.scrollHeight;
}

function carregarConversa(usuarioId) {
    if (usuarioIdAtual === usuarioId && conversaId) {
        return;
    }

    usuarioIdAtual = usuarioId;
    conversaId = null;

    try {
        const salva = sessionStorage.getItem(
            `saude_tiradentes_conversa_${usuarioId}`
        );

        if (salva && /^[0-9a-f-]{36}$/i.test(salva)) {
            conversaId = salva;
        }
    } catch (error) {
        console.error("Erro ao recuperar conversa:", error);
    }
}

function salvarConversa(id) {
    if (!id) return;

    conversaId = id;

    if (!usuarioIdAtual) return;

    try {
        sessionStorage.setItem(
            `saude_tiradentes_conversa_${usuarioIdAtual}`,
            id
        );
    } catch (error) {
        console.error("Erro ao salvar conversa:", error);
    }
}

function mostrarListaVazia(texto) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = texto;
    conversationList.replaceChildren(empty);
}

function renderizarConversas(conversas) {
    conversationList.replaceChildren();

    if (conversas.length === 0) {
        mostrarListaVazia("Suas conversas anteriores aparecerão aqui.");
        return;
    }

    conversas.forEach(conversa => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "conversation-item";
        button.dataset.conversationId = conversa.id;
        button.textContent = conversa.titulo || "Conversa sem título";
        button.title = button.textContent;

        if (conversa.id === conversaId) {
            button.classList.add("active-chat");
            button.setAttribute("aria-current", "true");
        }

        button.addEventListener("click", () => abrirConversa(conversa.id));
        conversationList.appendChild(button);
    });
}

async function carregarHistorico(usuarioId) {
    const requestId = ++historyRequestId;
    const { data, error } = await supabase
        .from("conversas")
        .select("id, titulo, atualizado_em")
        .eq("usuario_id", usuarioId)
        .order("atualizado_em", { ascending: false });

    if (requestId !== historyRequestId || usuarioId !== usuarioIdAtual) return;

    if (error) {
        console.error("Não foi possível carregar o histórico:", error);
        mostrarListaVazia("Não foi possível carregar seu histórico. Tente atualizar a página.");
        return;
    }

    const conversas = data || [];
    renderizarConversas(conversas);

    if (conversaId && conversas.some(conversa => conversa.id === conversaId)) {
        await abrirConversa(conversaId);
    } else if (conversaId) {
        conversaId = null;
        try {
            sessionStorage.removeItem(`saude_tiradentes_conversa_${usuarioId}`);
        } catch (errorStorage) {
            console.error("Erro ao limpar conversa salva:", errorStorage);
        }
        renderizarConversas(conversas);
    }
}

async function abrirConversa(id) {
    if (isSending || !usuarioIdAtual) return;

    conversaId = id;
    salvarConversa(id);
    conversationList.querySelectorAll(".conversation-item").forEach(button => {
        const active = button.dataset.conversationId === id;
        button.classList.remove("active-chat");
        button.removeAttribute("aria-current");
        if (active) {
            button.classList.add("active-chat");
            button.setAttribute("aria-current", "true");
        }
    });
    if (historyMediaQuery.matches) {
        setHistoryOpen(false);
    }

    const usuarioId = usuarioIdAtual;
    const requestId = ++historyRequestId;
    mensagensUsuarioNaConversa = 0;
    messages.replaceChildren();
    addMessage("Carregando conversa...", "bot");

    const { data, error } = await supabase
        .from("mensagens")
        .select("remetente, conteudo")
        .eq("conversa_id", id)
        .eq("usuario_id", usuarioId)
        .order("criada_em", { ascending: true });

    if (requestId !== historyRequestId || id !== conversaId) return;

    messages.replaceChildren();

    if (error) {
        console.error("Não foi possível carregar a conversa:", error);
        addMessage("Não foi possível carregar esta conversa. Tente novamente.", "bot");
        return;
    }

    (data || []).forEach(mensagem => {
        const remetente = mensagem.remetente === "usuario" ? "user" : "bot";
        const prefixo = remetente === "user" ? "👤 " : "🤖 ";
        addMessage(`${prefixo}${mensagem.conteudo}`, remetente);
        if (mensagem.remetente === "usuario") {
            mensagensUsuarioNaConversa++;
        }
    });

    if (!data || data.length === 0) {
        addMessage("Esta conversa ainda não tem mensagens.", "bot");
        return;
    }

    await mostrarFeedbackSeNecessario(id, usuarioId);
}

async function mostrarFeedbackSeNecessario(id, usuarioId) {
    if (
        mensagensUsuarioNaConversa < 5 ||
        feedbackSolicitadoPara.has(id)
    ) {
        return;
    }

    feedbackSolicitadoPara.add(id);

    const { data: feedbackExistente, error } = await supabase
        .from("feedbacks")
        .select("id")
        .eq("conversa_id", id)
        .eq("usuario_id", usuarioId)
        .maybeSingle();

    if (error) {
        feedbackSolicitadoPara.delete(id);
        console.error("Não foi possível verificar o feedback da conversa:", error);
        addMessage("Não foi possível verificar se esta conversa já foi avaliada.", "bot");
        return;
    }

    if (feedbackExistente || id !== conversaId) return;

    const card = document.createElement("section");
    card.className = "message bot feedback-card";
    card.setAttribute("aria-label", "Avalie sua experiência no chat");

    const title = document.createElement("h3");
    title.textContent = "Como está sendo sua experiência?";

    const description = document.createElement("p");
    description.textContent =
        "Você já enviou 5 mensagens nesta conversa. Sua avaliação ajuda a melhorar o serviço. Não inclua dados pessoais ou de saúde.";

    const form = document.createElement("form");
    const ratingLabel = document.createElement("label");
    ratingLabel.textContent = "Sua avaliação";
    ratingLabel.htmlFor = `chat-feedback-rating-${id}`;

    const rating = document.createElement("select");
    rating.id = ratingLabel.htmlFor;
    rating.required = true;
    [
        ["5", "5 — Muito boa"],
        ["4", "4 — Boa"],
        ["3", "3 — Regular"],
        ["2", "2 — Ruim"],
        ["1", "1 — Muito ruim"]
    ].forEach(([value, text]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = text;
        rating.append(option);
    });

    const commentLabel = document.createElement("label");
    commentLabel.textContent = "Comentário (opcional)";
    commentLabel.htmlFor = `chat-feedback-comment-${id}`;

    const comment = document.createElement("textarea");
    comment.id = commentLabel.htmlFor;
    comment.maxLength = 1000;
    comment.rows = 2;
    comment.placeholder = "Conte como podemos melhorar.";

    const actions = document.createElement("div");
    actions.className = "feedback-card-actions";

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = "Enviar avaliação";

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "feedback-dismiss";
    dismiss.textContent = "Agora não";

    const status = document.createElement("p");
    status.className = "feedback-card-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    actions.append(submit, dismiss);
    form.append(ratingLabel, rating, commentLabel, comment, actions);
    card.append(title, description, form, status);
    messages.append(card);
    messages.scrollTop = messages.scrollHeight;

    dismiss.addEventListener("click", () => card.remove());
    form.addEventListener("submit", async event => {
        event.preventDefault();
        submit.disabled = true;
        dismiss.disabled = true;
        status.classList.remove("feedback-error");
        status.textContent = "Enviando...";

        try {
            await registrarFeedback({
                conversaId: id,
                usuarioId,
                nota: Number(rating.value),
                comentario: comment.value
            });
            form.remove();
            description.textContent = "Obrigado! Seu feedback foi enviado.";
            status.textContent = "";
        } catch (error) {
            console.error("Erro ao enviar feedback do chat:", error);
            status.classList.add("feedback-error");
            status.textContent = error.message || "Não foi possível enviar o feedback.";
            submit.disabled = false;
            dismiss.disabled = false;
        }
    });
}

async function tratarSessao(session) {
    const usuario = session?.user;

    if (!usuario) {
        historyRequestId++;
        usuarioIdAtual = null;
        conversaId = null;
        mensagensUsuarioNaConversa = 0;
        mostrarListaVazia("Entre na sua conta para ver suas conversas.");
        messages.replaceChildren();
        addMessage(
            "👋 Olá! Sou o Assistente de Saúde de Tiradentes. Como posso te ajudar hoje?",
            "bot"
        );
        return;
    }

    if (usuarioIdAtual === usuario.id) return;

    usuarioIdAtual = usuario.id;
    carregarConversa(usuario.id);
    await carregarHistorico(usuario.id);
    await iniciarMensagemPendente();
}

async function iniciarMensagemPendente() {
    if (pendingMessageStarted) return;

    let message;

    try {
        message = sessionStorage.getItem(pendingMessageKey);
    } catch (error) {
        console.error("Não foi possível recuperar a mensagem inicial:", error);
        addMessage("Não foi possível recuperar sua mensagem inicial.", "bot");
        return;
    }

    if (!message?.trim()) return;

    pendingMessageStarted = true;

    try {
        sessionStorage.removeItem(pendingMessageKey);
    } catch (error) {
        pendingMessageStarted = false;
        input.value = message;
        console.error("Não foi possível limpar a mensagem inicial:", error);
        addMessage(
            "Sua mensagem está no campo. Revise-a e envie para iniciar a conversa.",
            "bot"
        );
        return;
    }

    novaConversa();
    input.value = message;
    await send();
}

async function send() {
    const texto = input.value.trim();

    if (!texto || isSending) return;

    isSending = true;

    if (sendButton) {
        sendButton.disabled = true;
    }

    let thinkingMessage;

    try {

        const {
            data: sessionData,
            error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError) {
            throw sessionError;
        }

        if (!sessionData.session) {
            addMessage(
                "Entre na sua conta para conversar com o assistente.",
                "bot"
            );

            return;
        }

        const usuarioId = sessionData.session.user.id;

        carregarConversa(usuarioId);

        addMessage(`👤 ${texto}`, "user");

        input.value = "";

        thinkingMessage = addMessage(
            "🤖 Pensando...",
            "bot"
        );

        const corpo = {
            mensagem: texto,
            ...(conversaId ? { conversa_id: conversaId } : {})
        };
        const conversaAnteriorId = conversaId;

        const { data, error } =
            await supabase.functions.invoke("chat-ia", {
                body: corpo,
                headers: {
                    Authorization:
                        `Bearer ${sessionData.session.access_token}`
                }
            });

        if (error) {
            console.error(
                "Erro ao chamar chat-ia:",
                error
            );

            const status =
                error.context instanceof Response
                    ? error.context.status
                    : undefined;

            if (status === 429) {
                let codigoErro;
                let mensagemErro;

                if (error.context instanceof Response) {
                    try {
                        const corpoErro = await error.context
                            .clone()
                            .json();

                        if (
                            corpoErro &&
                            typeof corpoErro === "object" &&
                            typeof corpoErro.codigo_erro === "string"
                        ) {
                            codigoErro = corpoErro.codigo_erro;
                        }

                        if (
                            corpoErro &&
                            typeof corpoErro === "object" &&
                            typeof corpoErro.error === "string"
                        ) {
                            mensagemErro = corpoErro.error;
                        }
                    } catch (erroLeitura) {
                        console.warn(
                            "Não foi possível ler os detalhes do erro 429:",
                            erroLeitura
                        );
                    }
                }

                if (
                    [
                        "cota_diaria_esgotada",
                        "cota_esgotada",
                        "limite_temporario",
                        "limite_indeterminado"
                    ].includes(codigoErro)
                ) {
                    throw new Error(
                        mensagemErro ||
                        "O limite de utilização da IA foi atingido. Tente novamente mais tarde."
                    );
                }

                throw new Error(
                    "O limite de utilização da IA foi atingido. Tente novamente mais tarde."
                );
            }

            if (status === 503 || status === 504) {
                throw new Error(
                    "A IA está temporariamente indisponível. Tente novamente em alguns instantes."
                );
            }

            throw new Error(
                "Não foi possível obter uma resposta da IA."
            );
        }

        if (data?.error) {
            throw new Error(data.error);
        }

        if (data?.conversa_id) {
            salvarConversa(data.conversa_id);
            mensagensUsuarioNaConversa = conversaAnteriorId === data.conversa_id
                ? mensagensUsuarioNaConversa + 1
                : 1;
            await carregarHistorico(usuarioId);
        }

        if (
            typeof data?.resposta !== "string" ||
            !data.resposta.trim()
        ) {
            throw new Error(
                "A IA não retornou uma resposta válida."
            );
        }

        const respostaElement = addMessage(
            `🤖 ${data.resposta}`,
            "bot"
        );

        addSources(
            data.fontes,
            respostaElement
        );
        if (data?.conversa_id) {
            await mostrarFeedbackSeNecessario(data.conversa_id, usuarioId);
        }

        if (data.registro_avaliacao === false) {
            console.warn(
                "A resposta foi gerada, mas houve falha no registro da avaliação."
            );
        }

        if (data.registro_fontes === false) {
            console.warn(
                "Algumas fontes não puderam ser registradas."
            );
        }

    } catch (error) {
        console.error(
            "Erro ao enviar mensagem:",
            error
        );

        addMessage(
            error.message ||
            "Não consegui processar sua mensagem.",
            "bot"
        );

    } finally {
        thinkingMessage?.remove();

        isSending = false;

        if (sendButton) {
            sendButton.disabled = false;
        }

        input.focus();
    }
}

function novaConversa() {
    if (isSending) return;

    conversaId = null;
    mensagensUsuarioNaConversa = 0;

    if (usuarioIdAtual) {
        try {
            sessionStorage.removeItem(
                `saude_tiradentes_conversa_${usuarioIdAtual}`
            );
        } catch (error) {
            console.error(
                "Erro ao iniciar nova conversa:",
                error
            );
        }
    }

    messages.innerHTML = "";
    conversationList.querySelectorAll(".conversation-item").forEach(button => {
        button.classList.remove("active-chat");
        button.removeAttribute("aria-current");
    });

    addMessage(
        "Olá! Sou o assistente do Saúde Tiradentes. Como posso ajudar?",
        "bot"
    );
}

function quick(tipo) {
    const perguntas = {
        consulta: "Como faço para marcar uma consulta?",
        vacina: "Onde posso tomar vacina?",
        exames: "Como funciona para fazer exames?",
        horario: "Qual o horário de atendimento?",
        emergencia: "Qual o contato de emergência?"
    };

    const pergunta = perguntas[tipo];

    if (!pergunta || isSending) return;

    input.value = pergunta;

    send();
}

window.send = send;
window.quick = quick;
window.novaConversa = novaConversa;

chatForm.addEventListener("submit", event => {
    event.preventDefault();
    send();
});

const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (_event, session) => {
        window.setTimeout(() => tratarSessao(session), 0);
    }
);

supabase.auth.getSession()
    .then(({ data, error }) => {
        if (error) throw error;
        return tratarSessao(data.session);
    })
    .catch(error => {
        console.error("Não foi possível verificar a sessão do chat:", error);
        mostrarListaVazia("Não foi possível verificar sua sessão.");
    });

window.addEventListener("pagehide", () => subscription.unsubscribe(), {
    once: true
});
