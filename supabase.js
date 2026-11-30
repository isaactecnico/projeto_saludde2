
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://gholkwrsszuevlvsiizn.supabase.co";
const SUPABASE_KEY = "sb_publishable_nATiIPRZk1bPGD44CKX3Gw_1CTmt12J";
export const REMEMBER_SESSION_KEY = "saude_tiradentes_lembrar";

const authStorage = {
    getItem(key) {
        const remember = localStorage.getItem(REMEMBER_SESSION_KEY);

        if (remember === "true") return localStorage.getItem(key);
        if (remember === "false") return sessionStorage.getItem(key);

        return sessionStorage.getItem(key) || localStorage.getItem(key);
    },
    setItem(key, value) {
        const remember = localStorage.getItem(REMEMBER_SESSION_KEY) !== "false";
        const storage = remember ? localStorage : sessionStorage;
        const otherStorage = remember ? sessionStorage : localStorage;

        storage.setItem(key, value);
        otherStorage.removeItem(key);
    },
    removeItem(key) {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
    }
};

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            storage: authStorage
        }
    }
);

export function setRememberSession(remember) {
    localStorage.setItem(REMEMBER_SESSION_KEY, String(remember));
}

export async function registerUserConsents({
    termsAccepted,
    privacyAccepted
}) {
    const { error } = await supabase.rpc("registrar_consentimentos", {
        p_termos_aceitos: termsAccepted,
        p_privacidade_aceita: privacyAccepted,
        p_sensitive_health: false
    });

    if (error) {
        throw new Error(
            `Não foi possível registrar os consentimentos: ${error.message}`
        );
    }
}

export async function syncUserProfile(user) {
    if (!user?.id) {
        throw new Error("Não foi possível identificar sua conta para atualizar o perfil.");
    }

    const metadata = user.user_metadata || {};
    const profile = {};

    if (typeof metadata.telefone === "string" && metadata.telefone.trim()) {
        profile.telefone = metadata.telefone.trim();
    }

    if (typeof metadata.nascimento === "string" && metadata.nascimento) {
        profile.nascimento = metadata.nascimento;
    }

    if (Object.keys(profile).length > 0) {
        const { error } = await supabase
            .from("usuarios")
            .update(profile)
            .eq("id", user.id);

        if (error) {
            throw new Error(
                `Não foi possível atualizar seu perfil no banco de dados: ${error.message}`
            );
        }
    }
}
