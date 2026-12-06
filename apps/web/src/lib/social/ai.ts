import "server-only";

// Cliente de IA do Social Studio — roda no servidor Next (não na edge).
// Mesma cadeia de provedores do ai-generate: OpenRouter pago primeiro,
// depois gratuitos (Groq, OR :free, NVIDIA) como fallback. Chaves vêm do
// ambiente ou de integration_secrets (provedor 'edge', AES-GCM).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/encryption";
import { sniffImageMime } from "./layers";

const TEXT_MODEL = process.env.AI_TEXT_MODEL?.trim() || "openai/gpt-4o-mini";
const IMAGE_MODEL = process.env.AI_IMAGE_MODEL?.trim() || "google/gemini-2.5-flash-image";
const NVIDIA_TEXT_MODEL = process.env.NVIDIA_TEXT_MODEL?.trim() || "meta/llama-3.2-90b-vision-instruct";
const NVIDIA_IMAGE_MODEL = process.env.NVIDIA_IMAGE_MODEL?.trim() || "black-forest-labs/flux.2-klein-4b";
const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
const GROQ_TEXT_MODEL = process.env.GROQ_TEXT_MODEL?.trim() || "openai/gpt-oss-120b";
const OR_FREE_TEXT_MODEL = process.env.OR_FREE_TEXT_MODEL?.trim() || "nvidia/nemotron-3-ultra-550b-a55b:free";
const VISION_MODELS = (process.env.VISION_MODEL?.trim()
  || "openai/gpt-4o-mini,google/gemini-2.5-flash-lite,google/gemma-4-26b-a4b-it:free,google/gemma-4-31b-it:free")
  .split(",").map((s) => s.trim()).filter(Boolean);
const REVIEW_MODEL = process.env.AI_REVIEW_MODEL?.trim() || "google/gemini-2.5-flash-lite";

const secretCache = new Map<string, { v: string | null; t: number }>();

export async function getSecret(name: string): Promise<string | null> {
  const env = process.env[name];
  if (env) return env;
  const hit = secretCache.get(name);
  if (hit && Date.now() - hit.t < 60_000) return hit.v;
  let v: string | null = null;
  try {
    const { data } = await createSupabaseAdminClient()
      .from("integration_secrets").select("valor_criptografado")
      .eq("provedor", "edge").eq("nome", name).maybeSingle();
    if (data?.valor_criptografado) v = decryptSecret(String(data.valor_criptografado), `edge:${name}`);
  } catch { /* sem chave → fallbacks */ }
  secretCache.set(name, { v, t: Date.now() });
  return v;
}

/** app_settings com fallback — configurações administráveis do motor. */
export async function getAppSetting<T>(key: string, fb: T): Promise<T> {
  try {
    const { data } = await createSupabaseAdminClient()
      .from("app_settings").select("value").eq("key", key).maybeSingle();
    return data?.value !== undefined && data.value !== null ? (data.value as T) : fb;
  } catch { return fb; }
}

type Msg = { role: string; content: unknown };

function firstContent(data: Record<string, unknown> | null): string | null {
  const ch = data && Array.isArray(data.choices) ? data.choices : [];
  const c = ch[0] && typeof ch[0] === "object"
    ? (ch[0] as Record<string, unknown>).message : null;
  const t = c && typeof c === "object" ? (c as Record<string, unknown>).content : null;
  return typeof t === "string" && t.trim() ? t : null;
}

export interface ChatResult { content: string; modelo: string }

/** POST JSON com retry em falhas transitórias (429/5xx/rede). 4xx desiste na hora. */
export async function postJson(url: string, init: RequestInit, timeoutMs: number, retries = 1, diag?: (msg: string) => void): Promise<Record<string, unknown> | null> {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
    if (res?.ok) return (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res) {
      const t = await res.text().catch(() => "");
      const m = /"message"\s*:\s*"([^"]{5,220})/.exec(t)?.[1] ?? t.slice(0, 140);
      diag?.(`${res.status} ${m.replace(/\s+/g, " ").trim().slice(0, 180)}`);
    }
    if (res && res.status !== 429 && res.status < 500) return null;
    if (i < retries) await new Promise((r) => setTimeout(r, 2500 * (i + 1) + Math.random() * 1500));
  }
  return null;
}

async function orChat(messages: Msg[], model: string, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return null;
  return postJson("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`, "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
      "X-Title": "SeekerAi",
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages }),
  }, timeoutMs);
}

async function groqChat(system: string, user: unknown, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
  const key = await getSecret("GROQ_API_KEY");
  if (!key) return null;
  return postJson("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: GROQ_TEXT_MODEL, stream: false, max_tokens: maxTokens,
      ...(GROQ_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  }, timeoutMs, 2);
}

let nvidiaDownUntil = 0;

async function nvidiaChat(system: string, user: unknown, maxTokens: number, timeoutMs: number, images?: string[]): Promise<Record<string, unknown> | null> {
  if (Date.now() < nvidiaDownUntil) return null;
  const key = await getSecret("NVIDIA_API_KEY");
  if (!key) return null;
  const content: unknown = images?.length
    ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : user;
  const d = await postJson(`${NVIDIA_BASE}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: NVIDIA_TEXT_MODEL, stream: false, max_tokens: maxTokens,
      ...(NVIDIA_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: system }, { role: "user", content }],
    }),
  }, timeoutMs);
  if (!d) nvidiaDownUntil = Date.now() + 3 * 60_000;
  return d;
}

/** Chat de texto com cadeia de fallbacks. `images` anexa URLs de visão. */
export async function chatText(opts: {
  system: string;
  user: string;
  maxTokens?: number;
  images?: string[];
  model?: string;
  timeoutMs?: number;
  /** "groq" tenta o Groq antes do pago (rápido, sem custo de OR). */
  prefer?: "groq";
}): Promise<ChatResult | null> {
  const maxTokens = opts.maxTokens ?? 3000;
  const timeout = opts.timeoutMs ?? 60_000;
  const userContent: unknown = opts.images?.length
    ? [{ type: "text", text: opts.user }, ...opts.images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : opts.user;
  const messages: Msg[] = [
    { role: "system", content: opts.system },
    { role: "user", content: userContent },
  ];
  // prefer:"groq" = economia primeiro; um `model` explícito (configurado
  // no admin/workspace) vence essa preferência — sem o guard a opção de
  // modelo era silenciosamente ignorada enquanto o Groq respondesse.
  if (opts.prefer === "groq" && !opts.images?.length && !opts.model) {
    const g = await groqChat(opts.system, opts.user, Math.min(maxTokens, 8192), timeout);
    const gc = firstContent(g);
    if (gc) return { content: gc, modelo: GROQ_TEXT_MODEL };
  }
  // Pago primeiro — qualidade. Modelo de visão quando há imagens.
  const model = opts.model ?? (opts.images?.length ? REVIEW_MODEL : TEXT_MODEL);
  const paid = await orChat(messages, model, maxTokens, timeout);
  let content = firstContent(paid);
  if (content) return { content, modelo: model };
  // Fallbacks gratuitos (sem visão na maioria — NVIDIA aceita image_url).
  if (!opts.images?.length) {
    const g = await groqChat(opts.system, opts.user, Math.min(maxTokens, 8192), Math.min(timeout, 30_000));
    content = firstContent(g);
    if (content) return { content, modelo: GROQ_TEXT_MODEL };
    const f = await orChat(messages, OR_FREE_TEXT_MODEL, maxTokens, Math.min(timeout, 30_000));
    content = firstContent(f);
    if (content) return { content, modelo: OR_FREE_TEXT_MODEL };
  }
  const nv = await nvidiaChat(opts.system, opts.user, Math.min(maxTokens, 8192), Math.min(timeout, 30_000), opts.images);
  content = firstContent(nv);
  if (content) return { content, modelo: NVIDIA_TEXT_MODEL };
  return null;
}

/** Extrai JSON de resposta do modelo (aceita fence ```json). */
export function parseJson<T = Record<string, unknown>>(raw: string | null | undefined): T | null {
  if (!raw) return null;
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) {
    const aStart = text.indexOf("["), aEnd = text.lastIndexOf("]");
    if (aStart < 0 || aEnd <= aStart) return null;
    try { return JSON.parse(text.slice(aStart, aEnd + 1)) as T; } catch { return null; }
  }
  try { return JSON.parse(text.slice(start, end + 1)) as T; } catch { return null; }
}

/** Visão: descreve imagens com modelos dedicados (gemma free → gemini).
 * `model` opcional (admin) é tentado antes da cadeia padrão.
 * `requireJson`: saída truncada/não-JSON (ex.: modelo com reasoning
 * esgotando max_tokens) cai para o próximo modelo em vez de devolver
 * conteúdo que o avaliador não consegue parsear. */
export async function visionDescribe(prompt: string, imageUrls: string[], maxTokens = 400, model?: string, requireJson = false, diag?: string[]): Promise<ChatResult | null> {
  const content = [
    { type: "text", text: prompt },
    ...imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
  ];
  const ok = (out: string | null) => !!out && (!requireJson || !!parseJson(out));
  const models = model && !VISION_MODELS.includes(model) ? [model, ...VISION_MODELS] : VISION_MODELS;
  for (const model of models) {
    const data = await orChat([{ role: "user", content }], model, maxTokens, 45_000);
    const out = firstContent(data);
    if (ok(out)) return { content: out!, modelo: model };
    diag?.push(`${model.replace(/^.*\//, "")}: ${data ? "sem JSON" : "falhou"}`);
  }
  const nv = await nvidiaChat("You describe images precisely and concisely.", prompt, maxTokens, 45_000, imageUrls);
  const out = firstContent(nv);
  if (ok(out)) return { content: out!, modelo: NVIDIA_TEXT_MODEL };
  diag?.push(`nvidia: ${nv ? "sem JSON" : "falhou"}`);
  return null;
}

/** Geração de imagem: NVIDIA FLUX (grátis) → OpenRouter (pago). */
export async function generateImage(prompt: string): Promise<{ url: string; modelo: string } | null> {
  const nvidiaKey = await getSecret("NVIDIA_API_KEY");
  if (nvidiaKey && Date.now() >= nvidiaDownUntil) {
    const res = await fetch(`${NVIDIA_BASE}/images/generations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${nvidiaKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: NVIDIA_IMAGE_MODEL, prompt, size: "1024x1024", response_format: "b64_json" }),
      signal: AbortSignal.timeout(120_000),
    }).catch(() => null);
    if (res?.ok) {
      const d = await res.json().catch(() => null) as { data?: { b64_json?: string; url?: string }[] } | null;
      const img = d?.data?.[0];
      const url = img?.url ?? (img?.b64_json ? `data:${sniffImageMime(Buffer.from(img.b64_json.slice(0, 88), "base64")) ?? "image/png"};base64,${img.b64_json}` : null);
      if (url) return { url, modelo: NVIDIA_IMAGE_MODEL };
    } else {
      nvidiaDownUntil = Date.now() + 3 * 60_000;
    }
  }
  const orKey = await getSecret("OPENROUTER_API_KEY");
  if (!orKey) return null;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${orKey}`, "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
      "X-Title": "SeekerAi",
    },
    body: JSON.stringify({ model: IMAGE_MODEL, modalities: ["image", "text"], messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(90_000),
  }).catch(() => null);
  const url = res?.ok ? extractOrImage(await res.json().catch(() => ({}))) : null;
  return url ? { url, modelo: IMAGE_MODEL } : null;
}

function extractOrImage(data: unknown): string | null {
  const d = data as Record<string, unknown> | null;
  const choices = d && Array.isArray(d.choices) ? d.choices : [];
  const message = choices[0] && typeof choices[0] === "object"
    ? (choices[0] as Record<string, unknown>).message : null;
  const images = message && typeof message === "object" && Array.isArray((message as Record<string, unknown>).images)
    ? (message as Record<string, unknown>).images as unknown[] : [];
  for (const img of images) {
    const u = img && typeof img === "object"
      ? ((img as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url : null;
    if (typeof u === "string") return u;
  }
  return null;
}

/** Edição de imagem por IA — referência com "permite modificações".
 * Envia a foto pro modelo de imagem do OpenRouter (gemini-image) com a
 * instrução de adaptação. Sem créditos/chave devolve null → a arte usa
 * a foto original. */
export async function editImage(imageUrl: string, instruction: string): Promise<{ url: string; modelo: string } | null> {
  const orKey = await getSecret("OPENROUTER_API_KEY");
  if (!orKey) return null;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${orKey}`, "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
      "X-Title": "SeekerAi",
    },
    body: JSON.stringify({
      model: IMAGE_MODEL, modalities: ["image", "text"],
      messages: [{ role: "user", content: [
        { type: "text", text: `Edit this image: ${instruction.slice(0, 500)}. Return only the edited image.` },
        { type: "image_url", image_url: { url: imageUrl } },
      ] }],
    }),
    signal: AbortSignal.timeout(90_000),
  }).catch(() => null);
  const url = res?.ok ? extractOrImage(await res.json().catch(() => ({}))) : null;
  return url ? { url, modelo: IMAGE_MODEL } : null;
}
