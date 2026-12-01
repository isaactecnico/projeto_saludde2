import { supabase } from "./supabase.js";
import { registrarFeedback } from "./feedback.js";

const section = document.getElementById("home-feedback");
const status = document.getElementById("home-feedback-status");
const form = document.getElementById("home-feedback-form");
const conversationSelect = document.getElementById("home-feedback-conversation");
const ratingSelect = document.getElementById("home-feedback-rating");
const commentInput = document.getElementById("home-feedback-comment");
const submitButton = form.querySelector('button[type="submit"]');

function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("feedback-error", isError);
}

function showFeedback(conversations) {
    const options = conversations.map(conversation => {
        const option = document.createElement("option");
        option.value = conversation.id;
        option.textContent = conversation.titulo || "Conversa sem título";
        return option;
    });

    conversationSelect.replaceChildren(...options);
    section.hidden = false;
    form.hidden = true;
    showStatus("");

    if (options.length === 0) {
        showStatus("Obrigado por avaliar suas conversas anteriores.");
        return;
    }

    form.hidden = false;
}

async function carregarFeedbackDoHistorico(user) {
    const { data: conversations, error: conversationsError } = await supabase
        .from("conversas")
        .select("id, titulo, atualizado_em")
        .eq("usuario_id", user.id)
        .order("atualizado_em", { ascending: false });

    if (conversationsError) throw conversationsError;
    if (!conversations?.length) return;

    const { data: feedbacks, error: feedbackError } = await supabase
        .from("feedbacks")
        .select("conversa_id")
        .eq("usuario_id", user.id);

    if (feedbackError) throw feedbackError;

    const avaliadas = new Set((feedbacks || []).map(feedback => feedback.conversa_id));
    const conversationsPendentes = conversations.filter(
        conversation => !avaliadas.has(conversation.id)
    );

    showFeedback(conversationsPendentes);
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    submitButton.disabled = true;
    showStatus("Enviando seu feedback...");

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("Entre na sua conta para enviar o feedback.");

        await registrarFeedback({
            conversaId: conversationSelect.value,
            usuarioId: data.session.user.id,
            nota: Number(ratingSelect.value),
            comentario: commentInput.value
        });

        form.hidden = true;
        showStatus("Obrigado! Seu feedback foi enviado.");
    } catch (error) {
        console.error("Erro ao enviar feedback da página inicial:", error);
        showStatus(error.message || "Não foi possível enviar o feedback.", true);
    } finally {
        submitButton.disabled = false;
    }
});

supabase.auth.getSession()
    .then(({ data, error }) => {
        if (error) throw error;
        if (data.session) return carregarFeedbackDoHistorico(data.session.user);
    })
    .catch(error => {
        console.error("Não foi possível carregar o feedback do histórico:", error);
        section.hidden = false;
        form.hidden = true;
        showStatus("Não foi possível carregar seu histórico para avaliar.", true);
    });
