import { describe, expect, it } from "vitest";
import { resolveDocCaps } from "./capabilities";
import { applyCommands, parseCopilotReply } from "./commands";
import { verifyAnalysis } from "./analyzer";
import type { ArtSpec } from "../layers";

const spec: ArtSpec = {
  v: 1,
  palette: { bg: "#111111", fg: "#ffffff", accent: "#ffcc00" },
  slides: [{
    layers: [
      { id: "bg0", type: "image", src: "https://x/img.png", x: 0, y: 0, w: 100, h: 100, locked: true },
      { id: "t1", type: "text", text: "PROMOÇÃO", x: 10, y: 20, w: 80, size: 60, weight: 800, color: "#ffffff" },
      { id: "b1", type: "shape", shape: "pill", x: 10, y: 70, w: 30, h: 5, fill: "#ffcc00" },
    ],
  }],
};

describe("resolveDocCaps", () => {
  it("classifica raster gen sem spec editável", () => {
    const c = resolveDocCaps({ meta: { engine: "gen" } });
    expect(c.kind).toBe("raster");
    expect(c.canLayerize).toBe(true);
    expect(c.editable).toBe(false);
  });
  it("ucf/intent também são raster decomponíveis", () => {
    expect(resolveDocCaps({ meta: { engine: "ucf" } }).canLayerize).toBe(true);
    expect(resolveDocCaps({ meta: { engine: "intent" } }).kind).toBe("raster");
  });
  it("spec_editavel → partial", () => {
    const c = resolveDocCaps({ meta: { engine: "gen", spec_editavel: { v: 1 } } });
    expect(c.kind).toBe("partial");
    expect(c.editable).toBe(true);
    expect(c.canLayerize).toBe(false);
  });
  it("composite/refs protegidas → protected, nunca extrai", () => {
    const c = resolveDocCaps({ meta: { engine: "composite" }, spec: { v: 1 } });
    expect(c.kind).toBe("protected");
    expect(c.canLayerize).toBe(false);
    expect(resolveDocCaps({ meta: { engine: "gen", tem_refs_protegidas: true } }).canLayerize).toBe(false);
  });
  it("template nativo → native", () => {
    const c = resolveDocCaps({ meta: { engine: "template" }, spec: { v: 1 } });
    expect(c.kind).toBe("native");
    expect(c.editable).toBe(true);
  });
});

describe("applyCommands", () => {
  it("aplica set_text e move_layer", () => {
    const r = applyCommands(spec, [
      { op: "set_text", layer: "t1", text: "OFERTA NOVA" },
      { op: "move_layer", layer: "t1", x: 5, y: 10 },
    ]);
    const t = r.spec.slides[0].layers.find((l) => l.id === "t1");
    expect(t?.text).toBe("OFERTA NOVA");
    expect(t?.x).toBe(5);
    expect(r.applied.length).toBe(2);
    // spec original intacto (imutável)
    expect(spec.slides[0].layers[1].text).toBe("PROMOÇÃO");
  });
  it("pula camada inexistente sem quebrar", () => {
    const r = applyCommands(spec, [{ op: "set_text", layer: "nope", text: "x" }]);
    expect(r.skipped).toContain("camada nope não encontrada");
    expect(r.spec.slides[0].layers.length).toBe(3);
  });
  it("add_text cria camada válida; remove_layer remove", () => {
    const r = applyCommands(spec, [
      { op: "add_text", slide: 0, text: "CTA aqui", x: 7, y: 80, w: 50, size: 30 },
      { op: "remove_layer", layer: "b1" },
    ]);
    const layers = r.spec.slides[0].layers;
    expect(layers.find((l) => l.id === "b1")).toBeUndefined();
    expect(layers.some((l) => l.text === "CTA aqui")).toBe(true);
  });
  it("duplicate_layer insere cópia deslocada", () => {
    const r = applyCommands(spec, [{ op: "duplicate_layer", layer: "t1" }]);
    expect(r.spec.slides[0].layers.length).toBe(4);
    const copy = r.spec.slides[0].layers.find((l) => l.id !== "t1" && l.text === "PROMOÇÃO");
    expect(copy?.x).toBeCloseTo(12);
  });
  it("set_palette só aceita cores válidas (sanitizer)", () => {
    const r = applyCommands(spec, [
      { op: "set_palette", accent: "#00ff88", bg: "javascript:alert(1)" },
    ]);
    expect(r.spec.palette.accent).toBe("#00ff88");
    expect(r.spec.palette.bg).toBe("#111111"); // inválido descartado
  });
  it("reorder_layer top leva pro fim (z mais alto)", () => {
    const r = applyCommands(spec, [{ op: "reorder_layer", layer: "bg0", dir: "top" }]);
    const ids = r.spec.slides[0].layers.map((l) => l.id);
    expect(ids[ids.length - 1]).toBe("bg0");
  });
});

describe("parseCopilotReply", () => {
  it("aceita resposta válida", () => {
    const r = parseCopilotReply({
      mensagem: "ok",
      comandos: [{ op: "hide_layer", layer: "t1" }],
      generativo: { instrucao: "troca a foto", modo: "pontual", motivo: "foto nova" },
    });
    expect(r?.comandos[0].op).toBe("hide_layer");
    expect(r?.generativo?.instrucao).toBe("troca a foto");
  });
  it("rejeita comando fora do schema", () => {
    const r = parseCopilotReply({
      mensagem: "ok",
      comandos: [{ op: "hack_everything", layer: "t1" }],
    });
    expect(r).toBeNull();
  });
});

describe("verifyAnalysis", () => {
  const base = { resumo: "", avisos: [] };
  it("deduplica ids e sinaliza sobreposições suspeitas", () => {
    const a = verifyAnalysis({
      ...base,
      elementos: [
        { id: "t1", tipo: "texto", nome: "a", papel: "", descricao: "", bbox: { x: 10, y: 10, w: 30, h: 10 }, confianca: 0.9, editabilidade: "tipado", acao_sugerida: "manter" },
        { id: "t1", tipo: "texto", nome: "dup", papel: "", descricao: "", bbox: { x: 10, y: 10, w: 30, h: 10 }, confianca: 0.5, editabilidade: "tipado", acao_sugerida: "manter" },
        { id: "t2", tipo: "texto", nome: "b", papel: "", descricao: "", bbox: { x: 11, y: 11, w: 29, h: 9 }, confianca: 0.8, editabilidade: "tipado", acao_sugerida: "manter" },
      ],
    });
    expect(a.elementos.length).toBe(2);
    expect(a.avisos.some((w) => w.includes("duplicidade"))).toBe(true);
  });
});

describe("mapFontToCatalog", () => {
  const catalog = ["Montserrat", "Playfair Display", "Inter", "Bebas Neue"];
  it("casa exato, substring e alternativas", async () => {
    const { mapFontToCatalog } = await import("./analyzer");
    expect(mapFontToCatalog("montserrat", catalog)).toBe("Montserrat");
    expect(mapFontToCatalog("Playfair Display SC", catalog)).toBe("Playfair Display");
    expect(mapFontToCatalog("Bebas", catalog)).toBe("Bebas Neue");
    expect(mapFontToCatalog("Comic Sans MS", catalog)).toBeNull();
    expect(mapFontToCatalog(null, catalog)).toBeNull();
  });
});

describe("pushVersion — original nunca sai do histórico", () => {
  it("v0 sobrevive ao limite de 10 versões", async () => {
    const { pushVersion } = await import("./versioning");
    let meta: Record<string, unknown> = {};
    for (let i = 0; i < 12; i++) {
      meta = {
        versoes: pushVersion(meta,
          { imagens: ["a.png"], spec: null, criado_em: "t0" },
          { imagens: ["a.png"], spec: { i }, origem: "extracao" }),
      };
    }
    const vs = meta.versoes as { origem: string }[];
    expect(vs.length).toBe(10);
    expect(vs[0].origem).toBe("original");
  });
});
