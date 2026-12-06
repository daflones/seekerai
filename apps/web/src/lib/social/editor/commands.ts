// Comandos tipados do copiloto — equivalente ao tool registry do
// ReDesign. `applyCommands` é puro: recebe o spec, devolve o novo
// spec + o que foi aplicado/ignorado. O cliente aplica o resultado
// como transação undoável; o servidor só valida (não persiste).
import { safeFill, sanitizeLayer, sanitizeSpec, type ArtLayer, type ArtSpec } from "../layers";
import { copilotCommandSchema, copilotReplySchema, type CopilotCommand, type CopilotReply } from "./schema";

export interface ApplyResult {
  spec: ArtSpec;
  applied: string[];
  skipped: string[];
}

/** Extrai e valida a resposta do copiloto (JSON → zod). */
export function parseCopilotReply(raw: unknown): CopilotReply | null {
  const parsed = copilotReplySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

let cid = 0;
const cmdId = () => `c${Date.now().toString(36)}${++cid}`;

function patchFromCmd(l: ArtLayer, cmd: CopilotCommand): ArtLayer {
  const p = { ...l };
  switch (cmd.op) {
    case "set_text": if (p.type === "text") p.text = cmd.text; break;
    case "move_layer":
      if (cmd.x !== undefined) p.x = cmd.x;
      if (cmd.y !== undefined) p.y = cmd.y;
      break;
    case "resize_layer":
      if (cmd.w !== undefined) p.w = cmd.w;
      if (cmd.h !== undefined) p.h = cmd.h;
      break;
    case "rotate_layer": p.rotation = cmd.rotation; break;
    case "set_opacity": p.opacity = cmd.opacity; break;
    case "hide_layer": p.hidden = true; break;
    case "show_layer": p.hidden = undefined; break;
    case "set_layer": {
      // Reusa o sanitizer: qualquer campo fora do modelo é descartado.
      const clean = sanitizeLayer({ ...p, ...cmd.patch, id: p.id, type: p.type });
      if (clean) return clean;
      break;
    }
    default: break;
  }
  return p;
}

export function applyCommands(spec: ArtSpec, commands: CopilotCommand[]): ApplyResult {
  const next: ArtSpec = JSON.parse(JSON.stringify(spec)) as ArtSpec;
  const applied: string[] = [];
  const skipped: string[] = [];

  const findLayer = (id: string): ArtLayer | undefined =>
    next.slides.flatMap((s) => s.layers).find((l) => l.id === id);

  for (const raw of commands) {
    const cmd = copilotCommandSchema.safeParse(raw);
    if (!cmd.success) { skipped.push("comando inválido"); continue; }
    const c = cmd.data;
    const slideIdx = "slide" in c ? c.slide ?? 0 : 0;

    if (c.op === "set_palette") {
      const patch = { bg: c.bg, fg: c.fg, accent: c.accent, muted: c.muted, surface: c.surface };
      for (const [k, v] of Object.entries(patch)) {
        const clean = safeFill(v);
        if (clean) (next.palette as unknown as Record<string, string | undefined>)[k] = clean;
      }
      applied.push("paleta atualizada");
      continue;
    }
    if (c.op === "set_slide_bg") {
      const s = next.slides[c.slide];
      if (!s) { skipped.push("slide inexistente"); continue; }
      s.bg = c.bg;
      applied.push("fundo do slide atualizado");
      continue;
    }
    if (c.op === "add_text" || c.op === "add_shape") {
      const s = next.slides[slideIdx];
      if (!s) { skipped.push("slide inexistente"); continue; }
      const layer = c.op === "add_text"
        ? sanitizeLayer({ id: cmdId(), type: "text", text: c.text, x: c.x, y: c.y, w: c.w,
            size: c.size, weight: c.weight, color: c.color, align: c.align, role: c.role })
        : sanitizeLayer({ id: cmdId(), type: "shape", shape: c.shape, x: c.x, y: c.y, w: c.w,
            h: c.h, fill: c.fill, radius: c.radius });
      if (!layer) { skipped.push("camada nova inválida"); continue; }
      s.layers.push(layer);
      applied.push(`camada ${layer.id} criada`);
      continue;
    }

    const l = findLayer(c.layer);
    if (!l) { skipped.push(`camada ${c.layer} não encontrada`); continue; }

    if (c.op === "remove_layer") {
      for (const s of next.slides) s.layers = s.layers.filter((x) => x.id !== c.layer);
      applied.push(`${c.layer} removida`);
      continue;
    }
    if (c.op === "duplicate_layer") {
      const s = next.slides.find((sl) => sl.layers.some((x) => x.id === c.layer));
      if (!s) { skipped.push("slide inexistente"); continue; }
      const copy = { ...l, id: cmdId(), x: l.x + 2, y: l.y + 2, locked: undefined };
      s.layers.splice(s.layers.indexOf(l) + 1, 0, copy);
      applied.push(`${c.layer} duplicada → ${copy.id}`);
      continue;
    }
    if (c.op === "reorder_layer") {
      const s = next.slides.find((sl) => sl.layers.some((x) => x.id === c.layer));
      if (!s) { skipped.push("slide inexistente"); continue; }
      const arr = s.layers;
      const i = arr.indexOf(l);
      arr.splice(i, 1);
      const to = c.dir === "top" ? arr.length : c.dir === "bottom" ? 0
        : c.dir === "up" ? Math.min(arr.length, i + 1) : Math.max(0, i - 1);
      arr.splice(to, 0, l);
      applied.push(`${c.layer} reordenada`);
      continue;
    }

    const patched = patchFromCmd(l, c);
    if (patched === l) { skipped.push(`${c.op} sem efeito`); continue; }
    Object.assign(l, patched);
    applied.push(`${c.layer}: ${c.op}`);
  }

  // Re-sanitiza: garante que qualquer patch via set_layer continue
  // dentro do modelo (cores válidas, limites etc.).
  const clean = sanitizeSpec(next);
  return { spec: clean ?? spec, applied, skipped };
}
