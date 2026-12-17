import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Emissor de notificações in-app — alimenta o sino da topbar.
// Chamar com o client admin (service role): a tabela não tem
// policy de INSERT pra authenticated.
export async function notifyUser(
  admin: SupabaseClient,
  userId: string,
  n: { tipo: string; titulo: string; corpo?: string; link_url?: string },
): Promise<void> {
  await admin.from("notifications").insert({
    user_id: userId,
    tipo: n.tipo,
    titulo: n.titulo.slice(0, 140),
    corpo: n.corpo?.slice(0, 500) ?? null,
    link_url: n.link_url?.startsWith("/") ? n.link_url.slice(0, 300) : null,
  }).then(() => {}, () => {});
}
