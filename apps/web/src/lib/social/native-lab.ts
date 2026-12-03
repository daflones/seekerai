import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";

export const IMAGE_MODEL = "openai/gpt-image-2.6-sunburst";
export const DIRECTOR = "openai/gpt-6.2-astra";
const TOOL = "openrouter:image_generation";
const parameters = (s: Snapshot) => ({model: IMAGE_MODEL, quality:"high", aspect_ratio:s.format==="feed"?"1:1":"4:5",output_format:"png"});
export const DIRECTIONS = `You are a senior advertising art director and graphic designer. Conceive a finished campaign piece, not a photograph with text added. Find one brand-specific idea and decide how the audience should feel and what they should notice first.
Direct the native image tool in English. Cover these decisions in order: (1) objective and format; (2) role of each image; (3) central concept; (4) art direction; (5) graphic construction; (6) typography and hierarchy; (7) exact on-art copy; (8) composition and relative positions; (9) finish; (10) essential restrictions. Describe visible decisions, not adjectives or a checklist of effects. Produce the image, not a written plan.
The primary image determines the subject. Respect its modification permission. Style references guide visual character, Instagram provides complementary brand context, and external design references supply techniques, never another subject, logo, layout or copy.
Use approved typography and strategic brand colors. Give scale, spacing, line breaks and negative space a purpose. Integrate photography with type and graphics; use masks, gradients, textures or expressive layers only when the concept benefits. Do not invent offers or identity marks. Keep mandatory wording literal and in the requested language; distinguish artwork from caption. Never force headline, subtitle and CTA. On revision preserve approved elements and change only what was requested.`;

export type LabRole = "primary" | "style" | "instagram" | "design" | "logo";
export type LabRef = { role: LabRole; path: string; hash: string; mime: string };
export type Snapshot = {
  name: string; brief: string; objective: string; mandatory: string; manual: string;
  brand: string; company: string; format: "feed" | "portrait"; modify: boolean;
  refs: LabRef[];
};
export type LabImage = LabRef & { bytes: Buffer };
export const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
export const imageData = (r: LabImage) => `data:${r.mime};base64,${r.bytes.toString("base64")}`;
export function labPrompt(s: Snapshot) {
  return [
    `Brand: ${s.name}. Format: ${s.format === "feed" ? "1:1" : "4:5"}.`,
    s.brief.trim() && `Brief: ${s.brief}`,
    s.objective.trim() ? `Objective: ${s.objective}` : "Choose an appropriate campaign objective and concept from the supplied brand context and references. Do not invent brand facts or offers.",
    `Approved identity: ${s.brand || "not supplied"}. Company context: ${s.company || "not supplied"}.`,
    `Mandatory wording, verbatim: ${s.mandatory || "(none)"}. Use the requested artwork language, or Brazilian Portuguese if unspecified.`,
    ...s.refs.map((r, i) => `Image ${i + 1}: ${r.role}.`),
    s.refs.some(r => r.role === "primary") ? s.modify
      ? "Professionally light and frame the primary subject. Do not substitute it with a subject from another reference."
      : "Original primary artwork will be composited in the lower half. Design around that zone: no text or duplicate subject there; do not redraw the subject." : "",
    s.refs.some(r => r.role === "logo") ? "Reserve the top-right corner for the official logo file. Do not draw a logo." : "Do not invent a logo.",
  ].filter(Boolean).join("\n");
}

export function responseBody(s: Snapshot, images: LabImage[], previous?: { id: string; edit: string; final: string }) {
  const content: { type: string; text?: string; image_url?: string }[] = [
    { type: "input_text", text: labPrompt(s) },
    ...images.map(r => ({ type: "input_image", image_url: imageData(r) })),
    ...(previous ? [{type:"input_text",text:`Last image: the previous composited artwork. Preserve approved elements and apply this change: ${previous.edit}`},{ type: "input_image", image_url: previous.final }] : []),
  ];
  return {
    model: DIRECTOR, instructions: DIRECTIONS, max_tool_calls: 1, parallel_tool_calls: false,
    input: [{ role: "user", content }],
    tools: [{ type: TOOL, parameters: parameters(s) }],
    tool_choice: "required",
  };
}

export async function nativeImage(mode: "B" | "C", key: string, s: Snapshot, refs: LabImage[], previous?: Parameters<typeof responseBody>[2]) {
  const headers = { Authorization: `Bearer ${key}`, "Content-Type":"application/json" };
  const prompt = `${s.manual}\n\n${labPrompt(s)}`;
  const endpoint = mode === "C" ? "responses" : "images";
  const body = JSON.stringify(mode === "C" ? responseBody(s,refs,previous) : {
    ...parameters(s),prompt,...(refs.length ? {input_references:refs.map(r=>({type:"image_url",image_url:{url:imageData(r)}}))} : {}),
  });
  const res = await fetch(`https://openrouter.ai/api/v1/${endpoint}`, { method: "POST", headers, body, signal: AbortSignal.timeout(180_000) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Error(`OpenRouter ${endpoint}: HTTP ${res.status} (${String(data?.error?.code ?? "request_failed").slice(0, 80)}); request-id ${res.headers.get("x-request-id") ?? "-"}`);
  const call = mode === "C" ? data?.output?.find((o: { type: string; status: string }) => o.type === TOOL && o.status === "completed") : null;
  const url = mode === "C" ? call?.result : data?.data?.[0]?.url;
  const raw = (typeof url === "string" && /^data:image\/(?:png|jpeg|webp);base64,/.test(url) ? url.slice(url.indexOf(",")+1) : null)
    ?? (mode==="B" ? data?.data?.[0]?.b64_json : null);
  if (typeof raw !== "string" || !raw.length || (mode === "C" && (data?.status !== "completed" || !data.id))) throw Error("Resposta sem imagem completa. Nenhum fallback executado.");
  return { bytes: Buffer.from(raw, "base64"), trace: {
    provider:"OpenRouter", endpoint, model: IMAGE_MODEL, director: mode === "C" ? data.model : null,
    prompt: mode === "C" ? previous?.edit ?? labPrompt(s) : prompt, instructions: mode === "C" ? DIRECTIONS : null,
    tool_prompt: call?.prompt ?? null, revised_prompt: call?.revised_prompt ?? null, response_id: mode === "C" ? data.id : null, call_id: call?.id ?? null,
    usage: data.usage ?? null, tool_usage: call?.usage ?? null, request_id: res.headers.get("x-request-id"),
  } };
}

/** Identical post-processing in all arms. Never trust a model to preserve pixels. */
export async function finishLabImage(raw: Buffer, refs: LabImage[], modify: boolean) {
  const image = sharp(raw, { limitInputPixels: 24_000_000 });
  const { width: w, height: h } = await image.metadata();
  if (!w || !h) throw Error("Imagem retornada inválida.");
  const layers: sharp.OverlayOptions[] = [];
  for (const ref of refs.filter(r => (!modify && r.role === "primary") || r.role === "logo")) {
    const logo = ref.role === "logo";
    const { data, info } = await sharp(ref.bytes).rotate().resize(
      Math.max(1, Math.floor(w * (logo ? .17 : 1))), Math.max(1, Math.floor(h * (logo ? .13 : .5))), { fit: "inside" },
    ).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: data, left: logo ? Math.floor(w * .96) - info.width : Math.floor((w - info.width) / 2),
      top: logo ? Math.floor(h * .04) : Math.floor(h * .75 - info.height / 2) });
  }
  return image.composite(layers).png().toBuffer();
}
