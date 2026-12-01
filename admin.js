import { supabase } from "./supabase.js";

const status = document.getElementById("admin-status");
const dashboard = document.getElementById("admin-dashboard");
const userCount = document.getElementById("admin-user-count");
const feedbackCount = document.getElementById("admin-feedback-count");
const feedbackList = document.getElementById("admin-feedback-list");
const userList = document.getElementById("admin-user-list");
const userSearch = document.getElementById("admin-user-search");
const userEmpty = document.getElementById("admin-user-empty");
let users = [];
let currentAdminId;

function showError(message) {
    status.textContent = message;
    status.classList.add("admin-error");
}

function renderFeedbacks(feedbacks) {
    feedbackList.replaceChildren();

    if (feedbacks.length === 0) {
        const empty = document.createElement("p");
        empty.className = "admin-empty";
        empty.textContent = "Ainda não há feedbacks enviados.";
        feedbackList.append(empty);
        return;
    }

    feedbacks.forEach(feedback => {
        const item = document.createElement("article");
        item.className = "admin-feedback-item";

        const meta = document.createElement("div");
        meta.className = "admin-feedback-meta";

        const rating = document.createElement("span");
        rating.textContent = `Nota: ${feedback.nota}/5`;

        const date = document.createElement("time");
        date.dateTime = feedback.criado_em;
        date.textContent = new Date(feedback.criado_em).toLocaleDateString("pt-BR");

        const comment = document.createElement("p");
        comment.textContent = feedback.comentario || "Sem comentário.";

        meta.append(rating, date);
        item.append(meta, comment);
        feedbackList.append(item);
    });
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Data indisponível"
        : date.toLocaleDateString("pt-BR");
}

function renderUsers() {
    const query = userSearch.value.trim().toLocaleLowerCase("pt-BR");
    const filteredUsers = users.filter(user =>
        `${user.nome} ${user.email}`.toLocaleLowerCase("pt-BR").includes(query)
    );

    userList.replaceChildren();

    filteredUsers.forEach(user => {
        const row = document.createElement("tr");
        const name = document.createElement("td");
        const email = document.createElement("td");
        const created = document.createElement("td");
        const active = document.createElement("td");
        const role = document.createElement("td");
        const action = document.createElement("td");
        const isAdmin = user.papel === "administrador";

        name.textContent = user.nome || "Sem nome";
        email.textContent = user.email || "Sem e-mail";
        created.textContent = formatDate(user.criado_em);
        active.textContent = user.ativo ? "Ativa" : "Inativa";
        role.className = `admin-user-role${isAdmin ? " admin" : ""}`;
        role.textContent = isAdmin ? "Administrador" : "Usuário";

        const button = document.createElement("button");
        button.type = "button";
        button.className = `admin-user-action${isAdmin ? " demote" : ""}`;
        button.textContent = isAdmin ? "Remover admin" : "Tornar admin";
        button.disabled = !user.ativo && !isAdmin;
        button.addEventListener("click", () => alterarPapel(user, button));
        action.append(button);

        row.append(name, email, created, active, role, action);
        userList.append(row);
    });

    userEmpty.hidden = filteredUsers.length !== 0;
}

async function alterarPapel(user, button) {
    const concederAdmin = user.papel !== "administrador";
    button.disabled = true;
    status.classList.remove("admin-error");
    status.textContent = concederAdmin
        ? `Concedendo acesso administrativo a ${user.nome}...`
        : `Removendo acesso administrativo de ${user.nome}...`;

    try {
        const { error } = await supabase.rpc("administrador_definir_papel", {
            p_usuario_id: user.id,
            p_administrador: concederAdmin
        });

        if (error) throw error;

        if (!concederAdmin && user.id === currentAdminId) {
            status.textContent = "Seu acesso administrativo foi removido. Redirecionando...";
            window.setTimeout(() => window.location.replace("index.html"), 1200);
            return;
        }

        user.papel = concederAdmin ? "administrador" : "usuario";
        renderUsers();

        const { data, error: listError } = await supabase.rpc(
            "administrador_listar_usuarios"
        );
        if (listError) {
            console.error("O papel foi alterado, mas não foi possível atualizar a lista:", listError);
            status.classList.add("admin-error");
            status.textContent = "Papel atualizado, mas não foi possível atualizar a lista.";
            return;
        }

        users = data || [];
        renderUsers();
        status.textContent = concederAdmin
            ? "O usuário agora é administrador."
            : "O acesso administrativo foi removido.";
    } catch (error) {
        console.error("Não foi possível alterar o papel do usuário:", error);
        status.classList.add("admin-error");
        status.textContent = error.message || "Não foi possível alterar o papel.";
        button.disabled = false;
    }
}

async function carregarPainel() {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;

    if (!sessionData.session) {
        window.location.replace("cadastro.html");
        return;
    }
    currentAdminId = sessionData.session.user.id;

    const { data: isAdmin, error: adminError } = await supabase.rpc("e_administrador");
    if (adminError) throw adminError;

    if (isAdmin !== true) {
        status.textContent = "Esta área está disponível apenas para administradores.";
        window.setTimeout(() => window.location.replace("index.html"), 1400);
        return;
    }

    const [
        { data: userData, error: usersError },
        { data: feedbacks, count: feedbacksTotal, error: feedbacksError }
    ] = await Promise.all([
        supabase.rpc("administrador_listar_usuarios"),
        supabase
            .from("feedbacks")
            .select("id, nota, comentario, criado_em", { count: "exact" })
            .order("criado_em", { ascending: false })
            .limit(25)
    ]);

    if (usersError) throw usersError;
    if (feedbacksError) throw feedbacksError;

    users = userData || [];
    userCount.textContent = String(users.length);
    feedbackCount.textContent = String(feedbacksTotal ?? 0);
    renderUsers();
    renderFeedbacks(feedbacks || []);
    status.textContent = "";
    dashboard.hidden = false;
}

userSearch.addEventListener("input", renderUsers);

carregarPainel().catch(error => {
    console.error("Não foi possível carregar o painel administrativo:", error);
    showError("Não foi possível carregar o painel. Tente novamente mais tarde.");
});
