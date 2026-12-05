import { describe, expect, it, vi } from "vitest";
import { cfgGet, resolveEngine, wsSettingLocal } from "./pipeline";

// Matriz de configuração efetiva (UCF V1.5 — Premium Universal §9):
// o que cada cenário resolve de fato, com a ORIGEM de cada valor
// (espaço → global app_settings → constante de código). Os GLOBALS
// abaixo espelham as linhas inseridas em app_settings nesta release —
// se o banco divergir, este teste é a especificação a ser corrigida.
const GLOBALS: Record<string, string> = {
  social_modelo_ad: "anthropic/claude-opus-4.8",
  social_modelo_copy: "anthropic/claude-sonnet-4.6",
  social_modelo_review: "google/gemini-3.1-pro-preview",
  social_modelo_edicao: "openai/gpt-image-2.6-sunburst",
  social_img_premium: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
  social_reflib: "1", social_reflib_max: "2", social_design_refs: "1",
  social_typo_specimens: "1",
  social_modo_teste: "1", social_max_attempts: "1", social_prompt_v: "v3",
  // social_ucf_enabled ausente → "1" (ligado); social_ucf_eval ausente → "0".
};

vi.mock("./ai", async (load) => ({
  ...await load<typeof import("./ai")>(),
  getAppSetting: (key: string, fb: unknown) =>
    Object.prototype.hasOwnProperty.call(GLOBALS, key) ? GLOBALS[key] : fb,
  getSecret: () => null,
}));
vi.mock("./designrefs", () => ({ researchDesignRefs: async () => null }));
vi.mock("./fonts", () => ({ loadArtFonts: () => [] }));

const ws = (settings: Record<string, string>) => ({ preferencias: { settings } });
const DUMARE = ws({
  social_engine: "ucf",
  social_modelo_ad: "anthropic/claude-opus-4.8",
  social_modelo_copy: "anthropic/claude-sonnet-4.6",
  social_modelo_review: "google/gemini-3.1-pro-preview",
  social_modelo_edicao: "openai/gpt-image-2.6-sunburst",
  social_img_premium: "openai/gpt-image-2.6-sunburst,google/gemini-3-pro-image",
  social_reflib: "1", social_reflib_max: "2", social_design_refs: "1",
  social_typo_specimens: "1", social_eval_mode: "nunca",
  social_max_refines: "0", social_max_attempts: "1", social_ucf_eval: "0",
});
const VERA = ws({ social_engine: "ucf" });
const VAZIO = ws({});
const PARCIAL = ws({ social_img_premium: "openai/meu-modelo", social_reflib: "0" });
const NOVO_LEAD = ws({});
const NOVO_USUARIO = ws({});

function origem(w: unknown, key: string): "espaco" | "global" | "codigo" {
  if (wsSettingLocal(w, key) !== undefined) return "espaco";
  return Object.prototype.hasOwnProperty.call(GLOBALS, key) ? "global" : "codigo";
}

async function resolved(w: unknown) {
  const engine = resolveEngine(
    String(await cfgGet(w, "social_engine", "") ?? ""),
    String(await cfgGet(w, "social_ucf_enabled", "1")) !== "0",
  );
  const planner = await cfgGet(w, "social_modelo_ad", "");
  const imgPremium = String(await cfgGet(w, "social_img_premium", ""))
    .split(",").map((x) => x.trim()).filter(Boolean);
  const reflibOn = String(await cfgGet(w, "social_reflib", "0")) === "1";
  const reflibMax = Math.min(3, Math.max(1, Number(await cfgGet(w, "social_reflib_max", 2)) || 2));
  const designResearch = String(await cfgGet(w, "social_design_refs", "1")) !== "0";
  const typoSpec = String(await cfgGet(w, "social_typo_specimens", "")) === "1";
  const ucfEval = String(await cfgGet(w, "social_ucf_eval", "0")) === "1";
  const evalMode = String(await cfgGet(w, "social_eval_mode", "auto")).trim() || "auto";
  const modoTeste = String(await cfgGet(w, "social_modo_teste", "")) === "1";
  const maxAttempts = Number(await cfgGet(w, "social_max_attempts", 3));
  // Uma arte UCF bem-sucedida: 1 planner + 1 imagem + pesquisa de design
  // (1 descrição) quando ativa + avaliação IG só com cache frio.
  const paidCalls = 2 + (designResearch ? 1 : 0) + (ucfEval ? 1 : 0);
  return { engine, planner, imgPremium, reflibOn, reflibMax, designResearch,
    typoSpec, ucfEval, evalMode, modoTeste, maxAttempts, paidCalls };
}

describe("config efetiva — premium universal", () => {
  it("Dumare: espaço e global coincidem — planner Opus, premium images, lib+typo on", async () => {
    const r = await resolved(DUMARE);
    expect(r).toMatchObject({
      engine: "ucf", planner: "anthropic/claude-opus-4.8",
      reflibOn: true, reflibMax: 2, designResearch: true,
      typoSpec: true, ucfEval: false, maxAttempts: 1, paidCalls: 3,
    });
    expect(r.imgPremium[0]).toBe("openai/gpt-image-2.6-sunburst");
    expect(origem(DUMARE, "social_modelo_ad")).toBe("espaco");
  });

  it("Vera Robalo: só social_engine local — todo o resto vem dos globais premium", async () => {
    const r = await resolved(VERA);
    expect(r).toMatchObject({ engine: "ucf", planner: "anthropic/claude-opus-4.8",
      reflibOn: true, typoSpec: true, ucfEval: false, paidCalls: 3 });
    expect(origem(VERA, "social_modelo_ad")).toBe("global");
    expect(origem(VERA, "social_typo_specimens")).toBe("global");
    expect(origem(VERA, "social_eval_mode")).toBe("codigo");
  });

  it("lead com settings vazios = novo lead = novo usuário: premium integral via globais", async () => {
    for (const w of [VAZIO, NOVO_LEAD, NOVO_USUARIO]) {
      const r = await resolved(w);
      expect(r).toMatchObject({ engine: "ucf", planner: "anthropic/claude-opus-4.8",
        reflibOn: true, reflibMax: 2, typoSpec: true,
        ucfEval: false, evalMode: "auto", maxAttempts: 1, paidCalls: 3 });
    }
  });

  it("lead parcial: override legítimo vence global; o resto herda premium", async () => {
    const r = await resolved(PARCIAL);
    expect(r.imgPremium).toEqual(["openai/meu-modelo"]); // override do espaço
    expect(r.reflibOn).toBe(false);                      // escolha do espaço respeitada
    expect(r.planner).toBe("anthropic/claude-opus-4.8"); // global
    expect(r.typoSpec).toBe(true);
    expect(origem(PARCIAL, "social_img_premium")).toBe("espaco");
    expect(origem(PARCIAL, "social_reflib")).toBe("espaco");
  });

  it("override explícito de motor por espaço é respeitado para qualquer conta", async () => {
    expect(await resolved(ws({ social_engine: "v4" })).then((r) => r.engine)).toBe("v4");
    expect(await resolved(ws({ social_engine: "intent" })).then((r) => r.engine)).toBe("intent");
    expect(resolveEngine("ucf", true)).toBe("ucf");
  });

  it("kill-switch global derruba UCF sem perder a escolha do espaço", async () => {
    GLOBALS.social_ucf_enabled = "0";
    try {
      expect(await resolved(DUMARE).then((r) => r.engine)).toBe("v4");
    } finally { delete GLOBALS.social_ucf_enabled; }
    // O valor do espaço permanece "ucf" — volta a valer quando religado.
    expect(wsSettingLocal(DUMARE, "social_engine")).toBe("ucf");
    expect(await resolved(DUMARE).then((r) => r.engine)).toBe("ucf");
  });
});
