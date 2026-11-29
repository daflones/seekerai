import "server-only";

// Cliente de IA do Social Studio — roda no servidor Next (não na edge).
// Mesma cadeia de provedores do ai-generate: OpenRouter pago primeiro,
// depois gratuitos (Groq, OR :free, NVIDIA) como fallback. Chaves vêm do
// ambiente ou de integration_secrets (provedor 'edge', AES-GCM).

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/encryption";

const TEXT_MODEL = process.env.AI_TEXT_MODEL?.trim() || "openai/gpt-4o-mini";
const IMAGE_MODEL = process.env.AI_IMAGE_MODEL?.trim() || "google/gemini-2.5-flash-image";
const NVIDIA_TEXT_MODEL = process.env.NVIDIA_TEXT_MODEL?.trim() || "meta/llama-3.2-90b-vision-instruct";
const NVIDIA_IMAGE_MODEL = process.env.NVIDIA_IMAGE_MODEL?.trim() || "black-forest-labs/flux.2-klein-4b";
const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
const GROQ_TEXT_MODEL = process.env.GROQ_TEXT_MODEL?.trim() || "openai/gpt-oss-120b";
const OR_FREE_TEXT_MODEL = process.env.OR_FREE_TEXT_MODEL?.trim() || "nvidia/nemotron-3-ultra-550b-a55b:free";
const VISION_MODELS = (process.env.VISION_MODEL?.trim()
  || "openai/gpt-4o-mini,google/gemini-2.5-flash,google/gemma-4-26b-a4b-it:free,google/gemma-4-31b-it:free")
  .split(",").map((s) => s.trim()).filter(Boolean);
const REVIEW_MODEL = process.env.AI_REVIEW_MODEL?.trim() || "google/gemini-2.5-flash";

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

type Msg = { role: string; content: unknown };

function firstContent(data: Record<string, unknown> | null): string | null {
  const ch = data && Array.isArray(data.choices) ? data.choices : [];
  const c = ch[0] && typeof ch[0] === "object"
    ? (ch[0] as Record<string, unknown>).message : null;
  const t = c && typeof c === "object" ? (c as Record<string, unknown>).content : null;
  return typeof t === "string" && t.trim() ? t : null;
}

export interface ChatResult { content: string; modelo: string }

async function orChat(messages: Msg[], model: string, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return null;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`, "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL ?? "https://seekerai.digital",
      "X-Title": "SeekerAi",
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages }),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

async function groqChat(system: string, user: unknown, maxTokens: number, timeoutMs: number): Promise<Record<string, unknown> | null> {
  const key = await getSecret("GROQ_API_KEY");
  if (!key) return null;
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: GROQ_TEXT_MODEL, stream: false, max_tokens: maxTokens,
      ...(GROQ_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

let nvidiaDownUntil = 0;

async function nvidiaChat(system: string, user: unknown, maxTokens: number, timeoutMs: number, images?: string[]): Promise<Record<string, unknown> | null> {
  if (Date.now() < nvidiaDownUntil) return null;
  const key = await getSecret("NVIDIA_API_KEY");
  if (!key) return null;
  const content: unknown = images?.length
    ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
    : user;
  const res = await fetch(`${NVIDIA_BASE}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: NVIDIA_TEXT_MODEL, stream: false, max_tokens: maxTokens,
      ...(NVIDIA_TEXT_MODEL.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [{ role: "system", content: system }, { role: "user", content }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => null);
  if (!res?.ok) {
    nvidiaDownUntil = Date.now() + 3 * 60_000;
    return null;
  }
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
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
  if (opts.prefer === "groq" && !opts.images?.length) {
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

/** Visão: descreve imagens com modelos dedicados (gemma free → gemini). */
export async function visionDescribe(prompt: string, imageUrls: string[], maxTokens = 400): Promise<ChatResult | null> {
  const content = [
    { type: "text", text: prompt },
    ...imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
  ];
  for (const model of VISION_MODELS) {
    const data = await orChat([{ role: "user", content }], model, maxTokens, 45_000);
    const out = firstContent(data);
    if (out) return { content: out, modelo: model };
  }
  const nv = await nvidiaChat("You describe images precisely and concisely.", prompt, maxTokens, 45_000, imageUrls);
  const out = firstContent(nv);
  return out ? { content: out, modelo: NVIDIA_TEXT_MODEL } : null;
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
      const url = img?.url ?? (img?.b64_json ? `data:image/png;base64,${img.b64_json}` : null);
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
  if (res?.ok) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const choices = Array.isArray(data.choices) ? data.choices : [];
    const message = choices[0] && typeof choices[0] === "object"
      ? (choices[0] as Record<string, unknown>).message : null;
    const images = message && typeof message === "object" && Array.isArray((message as Record<string, unknown>).images)
      ? (message as Record<string, unknown>).images as unknown[] : [];
    for (const img of images) {
      const u = img && typeof img === "object"
        ? ((img as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url : null;
      if (typeof u === "string") return { url: u, modelo: IMAGE_MODEL };
    }
  }
  return null;
}
