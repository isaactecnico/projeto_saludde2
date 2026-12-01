import { supabase } from "./supabase.js";

const status = document.getElementById("profile-status");
const content = document.getElementById("profile-content");
const profileForm = document.getElementById("profile-data-form");
const emailForm = document.getElementById("profile-email-form");
const passwordForm = document.getElementById("profile-password-form");
const nameInput = document.getElementById("profile-name");
const phoneInput = document.getElementById("profile-phone");
const birthInput = document.getElementById("profile-birth");
const emailInput = document.getElementById("profile-email");
const passwordInput = document.getElementById("profile-password");
const passwordConfirmInput = document.getElementById("profile-password-confirm");
const profileSubmit = profileForm.querySelector('button[type="submit"]');
const emailSubmit = emailForm.querySelector('button[type="submit"]');
const passwordSubmit = passwordForm.querySelector('button[type="submit"]');
let userId;
let currentEmail;

function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("profile-error", isError);
}

async function carregarPerfil() {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;

    if (!sessionData.session) {
        window.location.replace("cadastro.html");
        return;
    }

    userId = sessionData.session.user.id;

    const { data: profile, error } = await supabase
        .from("usuarios")
        .select("nome, email, telefone, nascimento")
        .eq("id", userId)
        .single();

    if (error) throw error;

    nameInput.value = profile.nome || "";
    phoneInput.value = profile.telefone || "";
    birthInput.value = profile.nascimento || "";
    currentEmail = profile.email || sessionData.session.user.email || "";
    emailInput.value = currentEmail;

    const today = new Date();
    birthInput.max = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

    content.hidden = false;
    showStatus("");
}

profileForm.addEventListener("submit", async event => {
    event.preventDefault();

    const nome = nameInput.value.trim();
    const telefone = phoneInput.value.trim();
    const nascimento = birthInput.value;

    if (!nome) {
        showStatus("Informe seu nome.", true);
        nameInput.focus();
        return;
    }

    if (nascimento && nascimento > birthInput.max) {
        showStatus("A data de nascimento não pode ser futura.", true);
        birthInput.focus();
        return;
    }

    profileSubmit.disabled = true;
    showStatus("Salvando seus dados...");

    try {
        const { data, error } = await supabase
            .from("usuarios")
            .update({
                nome,
                telefone: telefone || null,
                nascimento: nascimento || null
            })
            .eq("id", userId)
            .select("id")
            .single();

        if (error) throw error;
        if (data.id !== userId) {
            throw new Error("Não foi possível confirmar a atualização do perfil.");
        }
        showStatus("Seus dados foram atualizados.");
    } catch (error) {
        console.error("Não foi possível atualizar o perfil:", error);
        showStatus(error.message || "Não foi possível salvar seus dados.", true);
    } finally {
        profileSubmit.disabled = false;
    }
});

emailForm.addEventListener("submit", async event => {
    event.preventDefault();
    const email = emailInput.value.trim();

    if (!email || email.toLowerCase() === currentEmail.toLowerCase()) {
        showStatus("Informe um e-mail diferente do atual.", true);
        emailInput.focus();
        return;
    }

    emailSubmit.disabled = true;
    showStatus("Atualizando seu e-mail...");

    try {
        const { error } = await supabase.auth.updateUser({ email });
        if (error) throw error;

        currentEmail = email;
        showStatus("E-mail atualizado com sucesso.");
    } catch (error) {
        console.error("Não foi possível atualizar o e-mail:", error);
        showStatus(error.message || "Não foi possível alterar o e-mail.", true);
    } finally {
        emailSubmit.disabled = false;
    }
});

passwordForm.addEventListener("submit", async event => {
    event.preventDefault();
    const password = passwordInput.value;
    const confirmation = passwordConfirmInput.value;

    if (password.length < 6) {
        showStatus("A senha precisa ter pelo menos 6 caracteres.", true);
        passwordInput.focus();
        return;
    }

    if (password !== confirmation) {
        showStatus("As senhas não coincidem.", true);
        passwordConfirmInput.focus();
        return;
    }

    passwordSubmit.disabled = true;
    showStatus("Atualizando sua senha...");

    try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;

        passwordForm.reset();
        showStatus("Senha atualizada com sucesso.");
    } catch (error) {
        console.error("Não foi possível atualizar a senha:", error);
        showStatus(error.message || "Não foi possível alterar a senha.", true);
    } finally {
        passwordSubmit.disabled = false;
    }
});

carregarPerfil().catch(error => {
    console.error("Não foi possível carregar o perfil:", error);
    showStatus("Não foi possível carregar seus dados. Tente novamente mais tarde.", true);
});
