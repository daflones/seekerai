const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m) env[m[1]] = m[2];
}
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

// User IDs dos 13 contestadores
const userIds = [
  "276bf0cc-7169-4180-9991-0facf04f6afa", // Augusto Costa
  "2e5f9b68-9f62-4fdd-a220-8a349b99bc27", // Phillipe
  "34cd70fc-86a0-46ae-bb24-f1dadafa9fd4", // Otávio souza
  "3dcf4c5a-aac9-410b-bc4e-475d4e279720", // Francisco Sousa
  "417a50a2-b2d5-422d-947b-11de277672eb", // Dhyego Barbosa
  "51e8b4f4-6933-43fa-80f4-238b50315cb8", // Caua Yuri
  "bc9ef326-5758-4cb3-9b14-032df6e82a7b", // Fabiana pereira
  "d5736536-a138-421c-8b86-f018aade9798", // Ana Livia
  "d9bc971e-9d4e-4af6-83ee-a67fd4fcc4ab", // Fabricio silva
  "e53f7460-d6c2-4edf-a0b7-33f5a46fe327", // Frank Silva
  "e82abfd5-4f7e-44d6-8e7d-9b615a8b96a3", // gabriel
  "ed707716-6bdf-49e5-a4d4-a84b27ce027e", // kadson gonçalves brito
  "f7dbf9ba-2ae9-4d38-a2b7-6f304ce814c6", // Tiago
];

(async () => {
  const now = new Date().toISOString();
  const reason = "Contestação PIX aprovada - Conta desativada";

  console.log("Iniciando desativação de", userIds.length, "usuários...");

  // 1. Desativar sites (tem campos desativado_em e desativado_motivo)
  const { data: sitesData, error: sitesError } = await sb
    .from("sites")
    .update({
      publicado: false,
      desativado_em: now,
      desativado_motivo: reason,
    })
    .in("owner_id", userIds)
    .select("slug, owner_id");

  if (sitesError) {
    console.error("Erro ao desativar sites:", sitesError);
  } else {
    console.log("Sites desativados:", sitesData?.length || 0);
  }

  // 2. Cancelar subscriptions
  const { data: subsData, error: subsError } = await sb
    .from("subscriptions")
    .update({ status: "cancelled" })
    .in("user_id", userIds)
    .select("id, user_id");

  if (subsError) {
    console.error("Erro ao cancelar subscriptions:", subsError);
  } else {
    console.log("Subscriptions canceladas:", subsData?.length || 0);
  }

  // 3. Marcar payments como chargeback/refunded
  const { data: paysData, error: paysError } = await sb
    .from("payments")
    .update({ status: "chargeback" })
    .in("user_id", userIds)
    .select("id, user_id");

  if (paysError) {
    console.error("Erro ao atualizar payments:", paysError);
  } else {
    console.log("Payments marcados como chargeback:", paysData?.length || 0);
  }

  // 4. Atualizar profiles com nota de desativação (usando updated_at como marcador)
  // Não há campo específico, mas atualizamos updated_at para indicar ação
  const { data: profilesData, error: profilesError } = await sb
    .from("profiles")
    .update({
      updated_at: now,
      onboarding_concluido: false, // Força re-onboarding se tentar logar
    })
    .in("id", userIds)
    .select("id, nome");

  if (profilesError) {
    console.error("Erro ao atualizar profiles:", profilesError);
  } else {
    console.log("Profiles atualizados:", profilesData?.length || 0);
  }

  console.log("Desativação concluída!");
  process.exit(0);
})();
