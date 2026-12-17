import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { verifiedSession } from "@/lib/auth/session";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Voz do onboarding — ElevenLabs server-side (a chave nunca vai pro
// client). O nome sai do perfil autenticado, nunca do query param.
//
// Narrações fixas (etapas + encerramento) vivem em arquivos pré-gerados
// no bucket privado onboarding-audio: steps/{chave}.mp3 e
// steps/_finish-{pct}.mp3 — servidas via URL assinada, sem chamar a
// ElevenLabs. Ela só é usada em runtime pro welcome personalizado com o
// nome (cache ${uid}/voz-{hash}.mp3) ou pra regenerar um arquivo fixo
// que esteja faltando.

const FALLBACK_MODEL = "eleven_multilingual_v2";

// A marca é falada "Síquêr Êi Ái" — a grafia fonética força a pronúncia
// certa em pt-BR (literal "SeekerAI" saía soletrado/americanizado).
function speakify(texto: string) {
  return texto.replace(/\bseeker\s?ai\b|\bseekerai\b|\bseeker\b/gi, "Síquêr Êi Ái");
}

async function synth(apiKey: string, voiceId: string, texto: string, model: string) {
  const expressive = model.startsWith("eleven_v");
  return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: expressive ? `[warmly] ${speakify(texto)}` : speakify(texto),
      model_id: model, language_code: "pt",
      // v3/v4: entonação dirigida pelo próprio modelo + stability médio.
      // v2: style levemente alto + speaker boost = fala natural, não robótica.
      voice_settings: expressive
        ? { stability: 0.5, similarity_boost: 0.78, use_speaker_boost: true }
        : { stability: 0.46, similarity_boost: 0.78, style: 0.32, use_speaker_boost: true, speed: 1.0 },
    }),
    signal: AbortSignal.timeout(25_000),
  }).catch(() => null);
}

function slugify(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
}

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const params = new URL(request.url).searchParams;
  const qualParam = params.get("t");
  const qual = ["nome", "step", "finish", "invite", "origem", "obrigado"].includes(qualParam ?? "")
    ? qualParam! : "frase";
  const primeiro = session.profile?.nome?.trim().split(/\s+/)[0] ?? "";
  const admin = createSupabaseAdminClient();

  let texto: string;
  let path: string;
  if (qual === "step") {
    // Etapa: arquivo fixo steps/{chave}.mp3 — gerado uma vez e servido
    // pra sempre. ElevenLabs só roda se o arquivo estiver faltando.
    const chave = (params.get("step") ?? "").replace(/[^a-z0-9-_]/gi, "").slice(0, 40);
    if (!chave) return NextResponse.json({ error: "etapa inválida" }, { status: 400 });
    const { data: st } = await admin.from("onboarding_steps")
      .select("texto,narracao_texto").eq("chave", chave).eq("ativo", true).maybeSingle();
    if (!st) return NextResponse.json({ audio: null }, { status: 404 });
    texto = String(st.narracao_texto ?? "").trim() || String(st.texto);
    path = `steps/${chave}.mp3`;
  } else if (qual === "finish") {
    // Encerramento: fala o desconto real configurado pelo admin, sem o
    // nome — arquivo compartilhado por percentual (muda o %, regenera).
    const { data: set } = await admin.from("app_settings")
      .select("value").eq("key", "first_purchase_discount_pct").maybeSingle();
    const pct = Math.min(90, Math.max(0, Number(set?.value) || 0));
    texto = `Agora você já conhece o potencial do SeekerAI! Está na hora de transformar oportunidades em clientes. ${pct > 0 ? `Aproveite ${pct} por cento de desconto no primeiro plano — ` : ""}ou, se preferir, compre pacotes de créditos avulsos e use quando quiser, sem compromisso mensal. Assine e tenha a melhor ferramenta de prospecção sempre ao seu lado.`;
    path = `steps/_finish-${pct}.mp3`;
  } else if (qual === "invite" || qual === "origem" || qual === "obrigado") {
    // Narrações do fluxo dedicado — levam o nome, cache por usuário.
    const nome = primeiro ? `, ${primeiro}` : "";
    texto = qual === "invite"
      ? `E aí${nome}! Quer conhecer tudo o que o SeekerAI pode fazer por você? Preparamos uma apresentação rapidinha, guiada por mim. Mas se não quiser agora, sem problema — você pode começar a usar direto.`
      : qual === "origem"
        ? `Antes de começarmos${nome}, me conta uma coisa: por onde você conheceu a nossa plataforma? Pode falar — é só segurar o microfone — ou tocar numa das opções.`
        : `Anotado${nome}! Obrigado por compartilhar. Bora começar?`;
    const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
    const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "";
    const hash = createHash("sha1").update(`${qual}|${speakify(texto)}|${voiceId}|${model}`).digest("hex").slice(0, 12);
    path = `${session.user.id}/voz-${qual}-${hash}.mp3`;
  } else {
    // Welcome: narração gerada em runtime — leva o primeiro nome
    // do usuário. Cache por usuário; regen só quando nome/voz muda.
    texto = qual === "nome" && primeiro
      ? `Seja bem-vindo ao SeekerAI, ${primeiro}! Sua máquina de encontrar clientes.`
      : "Seja bem-vindo ao SeekerAI! Sua máquina de encontrar clientes.";
    const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
    const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "";
    const hash = createHash("sha1").update(`${speakify(texto)}|${voiceId}|${model}`).digest("hex").slice(0, 12);
    path = `${session.user.id}/voz-${slugify(texto) || "voz"}-${hash}.mp3`;
  }

  // Hit → URL assinada direto (nunca toca na ElevenLabs, nem precisa de chave).
  const file = path.split("/").pop()!;
  const folder = path.slice(0, path.lastIndexOf("/"));
  const { data: exists } = await admin.storage.from("onboarding-audio").list(folder, { search: file });
  if (!exists?.length) {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    const voiceId = process.env.ELEVENLABS_VOICE_ID;
    if (!apiKey || !voiceId) {
      return NextResponse.json({ audio: null, motivo: "voz não configurada" }, { status: 204 });
    }
    const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
    let res = await synth(apiKey, voiceId, texto, model);
    if (!res?.ok && model !== FALLBACK_MODEL) res = await synth(apiKey, voiceId, texto, FALLBACK_MODEL);
    if (!res?.ok) return NextResponse.json({ audio: null }, { status: 502 });
    const bytes = Buffer.from(await res.arrayBuffer());
    await admin.storage.from("onboarding-audio").upload(path, bytes, {
      contentType: "audio/mpeg", upsert: true,
    }).then(() => {}, () => {});
  }
  const { data: signed } = await admin.storage
    .from("onboarding-audio").createSignedUrl(path, 3600);
  if (!signed?.signedUrl) return NextResponse.json({ audio: null }, { status: 502 });
  return NextResponse.json({ audio: signed.signedUrl }, { headers: { "Cache-Control": "no-store" } });
}
