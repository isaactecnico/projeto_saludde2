import { supabase } from "./supabase.js";

export async function registrarFeedback({
    conversaId,
    usuarioId,
    nota,
    comentario
}) {
    const { error } = await supabase.from("feedbacks").insert({
        conversa_id: conversaId,
        usuario_id: usuarioId,
        nota,
        comentario: comentario.trim() || null
    });

    if (error) {
        throw new Error(`Não foi possível enviar seu feedback: ${error.message}`);
    }
}
