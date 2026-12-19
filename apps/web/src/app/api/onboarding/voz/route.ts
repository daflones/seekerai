import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { verifiedSession } from "@/lib/auth/session";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ONB, TTS_LANG, onbLang, speakify } from "@/lib/onboarding-i18n";

// Voz do onboarding — ElevenLabs server-side (a chave nunca vai pro
// client). Tudo localizado: ?lang= escolhe idioma + pronúncia da marca.
//
// Narrações fixas (etapas + encerramento) vivem em arquivos pré-gerados
// no bucket onboarding-audio: steps/{chave}-{lang}.mp3 (pt usa
// steps/{chave}.mp3) e steps/_finish-v2-{lang}.mp3 — servidas via URL
// assinada, sem chamar a ElevenLabs. Ela só roda em runtime pras
// narrações personalizadas com o nome (cache ${uid}/voz-*-{hash}.mp3)
// ou pra regenerar um arquivo fixo que esteja faltando.

const FALLBACK_MODEL = "eleven_multilingual_v2";

// Etapas cujo roteiro vem do código (onboarding-i18n) e não do banco,
// com a pasta da versão do áudio. Mudou o roteiro → sobe a versão.
const CODE_STEPS: Record<string, string> = { arsenal: "v3" };

async function synth(apiKey: string, voiceId: string, texto: string, model: string, lang: string) {
  const expressive = model.startsWith("eleven_v");
  return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: expressive ? `[warmly] ${speakify(texto, lang as Parameters<typeof speakify>[1])}` : speakify(texto, lang as Parameters<typeof speakify>[1]),
      model_id: model, language_code: lang,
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
  const qual = ["nome", "step", "finish", "invite", "origem", "obrigado", "resposta"].includes(qualParam ?? "")
    ? qualParam! : "frase";
  const lang = onbLang(params.get("lang") ?? undefined);
  const L = ONB[lang];
  const ttsCode = TTS_LANG[lang];
  const primeiro = session.profile?.nome?.trim().split(/\s+/)[0] ?? "";
  const admin = createSupabaseAdminClient();

  let texto: string;
  let path: string;
  if (qual === "step") {
    // Etapa: arquivo fixo steps/{chave}[-lang].mp3 — gerado uma vez e
    // servido pra sempre. PT mantém o nome antigo (já está no bucket).
    const chave = (params.get("step") ?? "").replace(/[^a-z0-9-_]/gi, "").slice(0, 40);
    if (!chave) return NextResponse.json({ error: "etapa inválida" }, { status: 400 });
    const { data: st } = await admin.from("onboarding_steps")
      .select("texto,narracao_texto").eq("chave", chave).eq("ativo", true).maybeSingle();
    if (!st) return NextResponse.json({ audio: null }, { status: 404 });
    const chaveKey = chave as keyof typeof L.steps;
    // "arsenal" segue o roteiro do código (site PRONTO em segundos, não
    // demonstração) em todos os idiomas — o texto casa com a animação.
    const fromCode = chave in CODE_STEPS || lang !== "pt";
    texto = fromCode && L.steps[chaveKey]
      ? L.steps[chaveKey].narracao
      : String(st.narracao_texto ?? "").trim() || String(st.texto);
    // Pasta versionada: roteiro novo = arquivo novo (o antigo não é servido).
    const v = CODE_STEPS[chave] ?? "v2";
    path = lang === "pt" ? `steps/${v}/${chave}.mp3` : `steps/${v}/${chave}-${lang}.mp3`;
  } else if (qual === "finish") {
    texto = L.narr.finish;
    path = lang === "pt" ? "steps/v2/_finish.mp3" : `steps/v2/_finish-${lang}.mp3`;
  } else if (qual === "resposta") {
    // Resposta contextual ao que a pessoa disse na origem: "que legal
    // que você veio pelo Instagram!". Cache COMPARTILHADO por texto
    // normalizado — quem falar a mesma coisa reaproveita o áudio.
    const o = (params.get("o") ?? "").toLowerCase().trim().slice(0, 80)
      .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
    const known = o && o in L.resp.origens;
    texto = known ? L.resp.origens[o] : o ? L.resp.outro(o) : L.resp.gen;
    const file = known ? `${o}.mp3`
      : o ? `${createHash("sha1").update(`${lang}|${o}`).digest("hex").slice(0, 16)}.mp3`
      : "gen.mp3";
    path = `steps/_resp2/${lang}/${file}`;
  } else if (qual === "invite" || qual === "origem" || qual === "obrigado") {
    // Narrações do fluxo — levam o nome, cache por usuário×idioma.
    texto = qual === "invite" ? L.narr.invite(primeiro)
      : qual === "origem" ? L.narr.origem(primeiro)
      : L.narr.obrigado(primeiro);
    const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
    const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "";
    const hash = createHash("sha1").update(`${qual}|${speakify(texto, lang)}|${voiceId}|${model}|${lang}`).digest("hex").slice(0, 12);
    path = `${session.user.id}/voz-${qual}-${hash}.mp3`;
  } else {
    // Welcome: narração gerada em runtime — leva o primeiro nome
    // do usuário. Cache por usuário; regen só quando nome/voz/lang muda.
    texto = L.narr.nome(primeiro);
    const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
    const voiceId = process.env.ELEVENLABS_VOICE_ID ?? "";
    const hash = createHash("sha1").update(`${speakify(texto, lang)}|${voiceId}|${model}|${lang}`).digest("hex").slice(0, 12);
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
    let res = await synth(apiKey, voiceId, texto, model, ttsCode);
    if (!res?.ok && model !== FALLBACK_MODEL) res = await synth(apiKey, voiceId, texto, FALLBACK_MODEL, ttsCode);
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
