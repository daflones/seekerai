import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { verifiedSession } from "@/lib/auth/session";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Voz do onboarding — ElevenLabs server-side (a chave nunca vai pro
// client). O nome sai do perfil autenticado, nunca do query param.
// Cache: ${uid}/${hash(nome+voz+modelo)}.mp3 no bucket privado
// onboarding-audio — regen só quando nome ou voz muda.

// Modelo expressivo por padrão (mesma família do AudioKit); se a voz não
// suportar, cai no multilingual_v2 com settings ajustados pra entonação.
const FALLBACK_MODEL = "eleven_multilingual_v2";

async function synth(apiKey: string, voiceId: string, texto: string, model: string) {
  const expressive = model.startsWith("eleven_v");
  return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: expressive ? `[warmly] ${texto}` : texto,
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

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    return NextResponse.json({ audio: null, motivo: "voz não configurada" }, { status: 204 });
  }

  const params = new URL(request.url).searchParams;
  const qualParam = params.get("t");
  const qual = qualParam === "nome" || qualParam === "step" || qualParam === "finish" ? qualParam : "frase";
  const primeiro = session.profile?.nome?.trim().split(/\s+/)[0] ?? "";
  const admin = createSupabaseAdminClient();

  let texto: string;
  let folder: string;
  if (qual === "step") {
    // Narração de etapa: TTS sob demanda do texto da etapa — cache
    // compartilhado por etapa (todos os usuários usam o mesmo áudio).
    const chave = (params.get("step") ?? "").replace(/[^a-z0-9-_]/gi, "").slice(0, 40);
    if (!chave) return NextResponse.json({ error: "etapa inválida" }, { status: 400 });
    const { data: st } = await admin.from("onboarding_steps")
      .select("texto,narracao_texto").eq("chave", chave).eq("ativo", true).maybeSingle();
    if (!st) return NextResponse.json({ audio: null }, { status: 404 });
    texto = String(st.narracao_texto ?? "").trim() || String(st.texto);
    folder = "steps";
  } else if (qual === "finish") {
    // Tela de conclusão: fala o desconto real configurado pelo admin e
    // vende as duas portas — plano ou créditos avulsos — com tom caloroso.
    const { data: set } = await admin.from("app_settings")
      .select("value").eq("key", "first_purchase_discount_pct").maybeSingle();
    const pct = Math.min(90, Math.max(0, Number(set?.value) || 0));
    texto = primeiro
      ? `Agora você já conhece o potencial do Seekerai, ${primeiro}! Está na hora de transformar oportunidades em clientes. ${pct > 0 ? `Aproveite ${pct} por cento de desconto no seu primeiro plano — ` : ""}ou, se preferir, compre pacotes de créditos avulsos e use quando quiser, sem compromisso mensal. Assine e tenha a melhor ferramenta de prospecção sempre ao seu lado.`
      : `Agora você já conhece o potencial do Seekerai! Está na hora de transformar oportunidades em clientes. ${pct > 0 ? `Aproveite ${pct} por cento de desconto no primeiro plano — ` : ""}ou compre pacotes de créditos avulsos e use quando quiser, sem compromisso mensal.`;
    folder = session.user.id; // pode levar o nome — cache por usuário
  } else {
    // "Seekerai" numa palavra só força a leitura correta da marca ("síquerai")
    // — "Seeker AI" separado saía soletrado. Texto descritivo e caloroso.
    texto = qual === "nome" && primeiro
      ? `Seja bem-vindo ao Seekerai, ${primeiro}! Sua máquina de encontrar clientes.`
      : "Seja bem-vindo ao Seekerai! Sua máquina de encontrar clientes.";
    folder = session.user.id;
  }

  const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
  const hash = createHash("sha1").update(`${texto}|${voiceId}|${model}`).digest("hex").slice(0, 12);
  const path = `${folder}/${slugify(texto) || "voz"}-${hash}.mp3`;

  // Cache hit → URL assinada (1h). Miss → gera, sobe, assina.
  const { data: exists } = await admin.storage.from("onboarding-audio").list(folder, { search: path.split("/")[1] });
  if (!exists?.length) {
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
