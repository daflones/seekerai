// Regenera as narrações FIXAS do onboarding no bucket onboarding-audio
// com a voz/modelo do .env.local — mesma lógica da rota /api/onboarding/voz:
//   steps/v2/{chave}[-{lang}].mp3    etapas ativas (pt usa nome sem sufixo)
//   steps/v2/_finish[-{lang}].mp3    encerramento
//   steps/_resp2/{lang}/{origem}.mp3 respostas conhecidas + gen.mp3
// Narrações com o nome do usuário continuam geradas em runtime (cache
// por usuário×voz×modelo — trocou a voz, gera de novo sozinho).
// Rodar:  node scripts/regen-onb-audio.ts            (todos)
//         node scripts/regen-onb-audio.ts oportunidades.mp3   (só o que casar)
// @ts-nocheck — script standalone de manutenção: importa o i18n com
// extensão .ts (Node >=23 roda direto, strip-types) e o tsc do app não
// precisa validá-lo.

import { readFileSync } from "node:fs";
import { ONB, ONB_LANGS, TTS_LANG, speakify } from "../src/lib/onboarding-i18n.ts";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim()]; }),
);

const API_KEY = env.ELEVENLABS_API_KEY;
const VOICE_ID = env.ELEVENLABS_VOICE_ID;
const MODEL = env.ELEVENLABS_MODEL || "eleven_v3";
const FALLBACK_MODEL = "eleven_multilingual_v2";
const SB_URL = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = "onboarding-audio";

if (!API_KEY || !VOICE_ID || !SB_URL || !SB_KEY) {
  console.error("Faltam ELEVENLABS_API_KEY/VOICE_ID ou SUPABASE_* no .env.local");
  process.exit(1);
}

async function synth(texto: string, model: string, lang: string) {
  const expressive = model.startsWith("eleven_v");
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": API_KEY!, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: expressive ? `[warmly] ${speakify(texto, lang as Parameters<typeof speakify>[1])}` : speakify(texto, lang as Parameters<typeof speakify>[1]),
      model_id: model, language_code: lang,
      voice_settings: expressive
        ? { stability: 0.5, similarity_boost: 0.78, use_speaker_boost: true }
        : { stability: 0.46, similarity_boost: 0.78, style: 0.32, use_speaker_boost: true, speed: 1.0 },
    }),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

async function upload(path: string, bytes: Buffer) {
  const res = await fetch(`${SB_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SB_KEY}`, apikey: SB_KEY!, "x-upsert": "true", "Content-Type": "audio/mpeg" },
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  return !!res?.ok;
}

// Textos das etapas em pt: preferência ao narracao_texto do banco (é o
// que a rota usaria pra gerar), caindo pro i18n se a consulta falhar.
async function ptStepTexts(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const res = await fetch(`${SB_URL}/rest/v1/onboarding_steps?select=chave,narracao_texto,texto&ativo=eq.true`, {
    headers: { apikey: SB_KEY!, Authorization: `Bearer ${SB_KEY}` },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const rows = res?.ok ? await res.json().catch(() => []) : [];
  for (const r of rows as { chave: string; narracao_texto: string | null; texto: string }[]) {
    out[r.chave] = String(r.narracao_texto ?? "").trim() || r.texto;
  }
  return out;
}

const jobs: { path: string; texto: string; lang: string }[] = [];
const ptTexts = await ptStepTexts();
for (const chave of Object.keys(ONB.pt.steps)) {
  jobs.push({ path: `steps/v2/${chave}.mp3`, texto: ptTexts[chave] ?? ONB.pt.steps[chave as keyof typeof ONB.pt.steps].narracao, lang: "pt" });
}
jobs.push({ path: "steps/v2/_finish.mp3", texto: ONB.pt.narr.finish, lang: "pt" });
for (const lang of ONB_LANGS.filter((l) => l !== "pt")) {
  const L = ONB[lang];
  for (const chave of Object.keys(L.steps)) {
    jobs.push({ path: `steps/v2/${chave}-${lang}.mp3`, texto: L.steps[chave as keyof typeof L.steps].narracao, lang });
  }
  jobs.push({ path: `steps/v2/_finish-${lang}.mp3`, texto: L.narr.finish, lang });
}
for (const lang of ONB_LANGS) {
  const L = ONB[lang];
  for (const [k, v] of Object.entries(L.resp.origens)) {
    jobs.push({ path: `steps/_resp2/${lang}/${k}.mp3`, texto: v, lang });
  }
  jobs.push({ path: `steps/_resp2/${lang}/gen.mp3`, texto: L.resp.gen, lang });
}

const filter = process.argv[2];
const todo = filter ? jobs.filter((j) => j.path.includes(filter)) : jobs;
console.log(`${todo.length}/${jobs.length} arquivos pra gerar (voz ${VOICE_ID}, modelo ${MODEL})`);
let ok = 0, fail = 0;
for (const j of todo) {
  let bytes = await synth(j.texto, MODEL, TTS_LANG[j.lang as keyof typeof TTS_LANG]);
  if (!bytes && MODEL !== FALLBACK_MODEL) bytes = await synth(j.texto, FALLBACK_MODEL, TTS_LANG[j.lang as keyof typeof TTS_LANG]);
  if (!bytes) { console.log(`  FAIL tts  ${j.path}`); fail++; continue; }
  if (await upload(j.path, bytes)) { console.log(`  ok       ${j.path}`); ok++; }
  else { console.log(`  FAIL up   ${j.path}`); fail++; }
  await new Promise((r) => setTimeout(r, 250));
}
console.log(`Pronto: ${ok} ok, ${fail} falhas`);
