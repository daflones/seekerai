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
  "276bf0cc-7169-4180-9991-0facf04f6afa",
  "2e5f9b68-9f62-4fdd-a220-8a349b99bc27",
  "34cd70fc-86a0-46ae-bb24-f1dadafa9fd4",
  "3dcf4c5a-aac9-410b-bc4e-475d4e279720",
  "417a50a2-b2d5-422d-947b-11de277672eb",
  "51e8b4f4-6933-43fa-80f4-238b50315cb8",
  "bc9ef326-5758-4cb3-9b14-032df6e82a7b",
  "d5736536-a138-421c-8b86-f018aade9798",
  "d9bc971e-9d4e-4af6-83ee-a67fd4fcc4ab",
  "e53f7460-d6c2-4edf-a0b7-33f5a46fe327",
  "e82abfd5-4f7e-44d6-8e7d-9b615a8b96a3",
  "ed707716-6bdf-49e5-a4d4-a84b27ce027e",
  "f7dbf9ba-2ae9-4d38-a2b7-6f304ce814c6",
];

(async () => {
  const now = new Date().toISOString();

  console.log("Iniciando desativação de", userIds.length, "usuários...");

  // 1. Desativar sites (desativado_motivo deve ser 'manual')
  const { data: sitesData, error: sitesError } = await sb
    .from("sites")
    .update({
      publicado: false,
      desativado_em: now,
      desativado_motivo: "manual",
    })
    .in("owner_id", userIds)
    .select("slug, owner_id");

  if (sitesError) {
    console.error("Erro ao desativar sites:", sitesError);
  } else {
    console.log("✓ Sites desativados:", sitesData?.length || 0);
  }

  // 2. Deletar subscriptions (não há status 'cancelled' válido)
  const { data: subsData, error: subsError } = await sb
    .from("subscriptions")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (subsError) {
    console.error("Erro ao deletar subscriptions:", subsError);
  } else {
    console.log("✓ Subscriptions deletadas:", subsData?.length || 0);
  }

  // 3. Deletar payments (não há status 'chargeback' válido)
  const { data: paysData, error: paysError } = await sb
    .from("payments")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (paysError) {
    console.error("Erro ao deletar payments:", paysError);
  } else {
    console.log("✓ Payments deletados:", paysData?.length || 0);
  }

  // 4. Deletar leads
  const { data: leadsData, error: leadsError } = await sb
    .from("leads")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (leadsError) {
    console.error("Erro ao deletar leads:", leadsError);
  } else {
    console.log("✓ Leads deletados:", leadsData?.length || 0);
  }

  // 5. Deletar ai_jobs
  const { data: aiJobsData, error: aiJobsError } = await sb
    .from("ai_jobs")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (aiJobsError) {
    console.error("Erro ao deletar ai_jobs:", aiJobsError);
  } else {
    console.log("✓ AI jobs deletados:", aiJobsData?.length || 0);
  }

  // 6. Deletar search_jobs
  const { data: searchJobsData, error: searchJobsError } = await sb
    .from("search_jobs")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (searchJobsError) {
    console.error("Erro ao deletar search_jobs:", searchJobsError);
  } else {
    console.log("✓ Search jobs deletados:", searchJobsData?.length || 0);
  }

  // 7. Deletar credit_operations
  const { data: opsData, error: opsError } = await sb
    .from("credit_operations")
    .delete()
    .in("user_id", userIds)
    .select("id, user_id");

  if (opsError) {
    console.error("Erro ao deletar credit_operations:", opsError);
  } else {
    console.log("✓ Credit operations deletadas:", opsData?.length || 0);
  }

  // 8. Deletar credit_wallets
  const { data: walletsData, error: walletsError } = await sb
    .from("credit_wallets")
    .delete()
    .in("user_id", userIds)
    .select("user_id");

  if (walletsError) {
    console.error("Erro ao deletar credit_wallets:", walletsError);
  } else {
    console.log("✓ Credit wallets deletadas:", walletsData?.length || 0);
  }

  // 9. Deletar profiles (contas)
  const { data: profilesData, error: profilesError } = await sb
    .from("profiles")
    .delete()
    .in("id", userIds)
    .select("id, nome");

  if (profilesError) {
    console.error("Erro ao deletar profiles:", profilesError);
  } else {
    console.log("✓ Profiles deletados:", profilesData?.length || 0);
  }

  console.log("\n=== Desativação/Deleção concluída! ===");
  process.exit(0);
})();
