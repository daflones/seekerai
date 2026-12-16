// Replica o fluxo de "Gerar Brand Kit" do quadro de leads sem passar pela UI:
// minta um JWT do usuario via admin.generateLink + verifyOtp, cria o job
// em ai_jobs e chama o gen-service local (/ai-generate, generate_site).
// Uso: node --env-file=.env.local scripts/gen-lead-brandkit.mjs <leadId>
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const LEAD_ID = process.argv[2];
const GEN_URL = process.env.GEN_URL ?? "http://localhost:8080/ai-generate";
const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!LEAD_ID || !url || !serviceKey || !anonKey) {
  console.error("Uso: node --env-file=.env.local scripts/gen-lead-brandkit.mjs <leadId>");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const { data: lead, error: leadErr } = await admin.from("leads")
  .select("id,user_id,nome,categoria,endereco,bairro,cidade,uf,telefone,site,avaliacao,total_avaliacoes,imagem,maps_url,instagram,service_slug")
  .eq("id", LEAD_ID).single();
if (leadErr || !lead) { console.error("lead não encontrado:", leadErr?.message); process.exit(1); }
const { data: userRow } = await admin.auth.admin.getUserById(lead.user_id);
const email = userRow?.user?.email;
console.log("lead:", lead.nome, "| dono:", email);

// 1) JWT do usuário (magiclink -> verifyOtp)
const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email });
if (linkErr || !link?.properties?.hashed_token) { console.error("generateLink:", linkErr?.message); process.exit(1); }
const anon = createClient(url, anonKey, { auth: { persistSession: false } });
const { data: sess, error: otpErr } = await anon.auth.verifyOtp({ type: "email", token_hash: link.properties.hashed_token });
if (otpErr || !sess.session?.access_token) { console.error("verifyOtp:", otpErr?.message); process.exit(1); }
const token = sess.session.access_token;

// 2) Job em ai_jobs (mesmo insert da rota /api/ai-jobs)
const requestRef = randomUUID();
const { data: job, error: jobErr } = await admin.from("ai_jobs")
  .insert({ user_id: lead.user_id, lead_id: lead.id, tipo: "generate_brandkit", request_ref: requestRef })
  .select("id").single();
if (jobErr || !job) { console.error("ai_jobs:", jobErr?.message); process.exit(1); }
console.log("job:", job.id);

// 3) Chamada idêntica à rota — pipeline premium (IG scrape + imagens reais)
const prompt = "Crie o site institucional completo deste estabelecimento, pronto para publicar. " +
  "Nome, categoria, endereço, telefone e avaliação estão no contexto — use-os de verdade. " +
  "Extraia a identidade visual do Instagram: cores dominantes, tipografia, clima e mood do feed.";
const res = await fetch(GEN_URL, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, apikey: anonKey, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "generate_brandkit",
    serviceSlug: lead.service_slug ?? "sites",
    businessRef: lead.id,
    requestRef,
    lang: "pt",
    prompt,
    context: {
      nome: lead.nome, categoria: lead.categoria, endereco: lead.endereco,
      cidade: lead.cidade, uf: lead.uf, telefone: lead.telefone, site: lead.site,
      avaliacao: lead.avaliacao, totalAvaliacoes: lead.total_avaliacoes,
      imagem: lead.imagem, mapsUrl: lead.maps_url, instagram: lead.instagram,
    },
    jobId: job.id,
    jobTable: "ai_jobs",
  }),
  signal: AbortSignal.timeout(560_000),
});
const data = await res.json().catch(() => ({}));
if (!res.ok || typeof data.conteudo !== "string") {
  const erro = data.erro ?? data.error ?? `HTTP ${res.status}`;
  await admin.from("ai_jobs").update({ status: "error", erro, updated_at: new Date().toISOString() }).eq("id", job.id);
  console.error("FALHOU:", erro);
  process.exit(1);
}

// 4) Pós-processamento igual à rota: lead_outputs + job done.
await admin.from("lead_outputs").insert({
  lead_id: lead.id, user_id: lead.user_id, tipo: "generate_brandkit",
  conteudo: data.conteudo, modelo: data.modelo ?? null,
});
await admin.from("ai_jobs").update({
  status: "done",
  result: { modelo: data.modelo ?? null, siteSlug: data.siteSlug ?? null, siteUrl: data.siteUrl ?? null },
  progresso: 100, etapa: "Concluída", updated_at: new Date().toISOString(),
}).eq("id", job.id);
console.log("OK — site:", data.siteUrl, "| reais:", data.imagensReais, "geradas:", data.imagensGeradas);
if (data.imagemErros?.length) console.log("erros de imagem:", data.imagemErros);
