
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://gholkwrsszuevlvsiizn.supabase.co";
const SUPABASE_KEY = "sb_publishable_nATiIPRZk1bPGD44CKX3Gw_1CTmt12J";

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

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

    if (Object.keys(profile).length === 0) return;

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
