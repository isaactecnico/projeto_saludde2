
import {
    REMEMBER_SESSION_KEY,
    setRememberSession,
    supabase,
    syncUserProfile
} from "./supabase.js";

// Animação do título
const texto = "Bem-vindo de volta! Saúde Tiradentes";
const el = document.getElementById("texto");

let i = 0;

function digitar() {
    if (el && i < texto.length) {
        el.textContent += texto.charAt(i);
        i++;
        setTimeout(digitar, 55);
    }
}

if (el) digitar();

// Elementos do formulário
const emailInput = document.getElementById("emailInput");
const passwordInput = document.getElementById("passwordInput");
const rememberInput = document.getElementById("rememberInput");
const submitBtn = document.getElementById("submitBtn");
const authForm = document.getElementById("authForm");
const formMessage = document.getElementById("formMessage");

rememberInput.checked =
    localStorage.getItem(REMEMBER_SESSION_KEY) === "true";

function showMessage(message, error = false) {
    if (!formMessage) return;

    formMessage.textContent = message;
    formMessage.classList.add("show");
    formMessage.style.color = error ? "#dc2626" : "#0f766e";
}

// Enviar formulário ao Supabase
authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    submitBtn.disabled = true;
    submitBtn.textContent = "Aguarde...";

    try {
        setRememberSession(rememberInput.checked);
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        if (!data.session) {
            throw new Error("Não foi possível iniciar sua sessão.");
        }

        await syncUserProfile(data.user);
        showMessage("Login realizado com sucesso! Redirecionando...");

        setTimeout(() => {
            window.location.href = "index.html?v=20261129.1";
        }, 1200);
    } catch (error) {
        showMessage(error.message || "Ocorreu um erro.", true);

        submitBtn.disabled = false;
        submitBtn.textContent = "Entrar";
    }
});
