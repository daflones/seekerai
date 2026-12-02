import { describe, expect, it } from "vitest";

const KIT = (sel: number) => ({
  cores: {
    propostas: [
      { nome: "Maré", personalidade: "sensorial", harmonia: "analoga",
        cores: { primaria: "#0e5a5a", destaque: "#e0885a", fundo_claro: "#f5efe4", fundo_escuro: "#1c2a28", texto: "#20302e" },
        auxiliares: ["#d8c9a8"],
        combinacoes: [{ contexto: "escura", fundo: "#1c2a28", titulos: "#f5efe4", textos: "#d8c9a8", destaque: "#e0885a" }] },
      { nome: "Tinta", cores: { primaria: "#7a1f2b", destaque: "#f0b429", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
    ],
    selecionada: sel, recomendada: 0,
  },
});

describe("colorDistance — distância perceptual OKLab", () => {
  it("idênticas = 0; quase iguais < 0.05; distintas > 0.3", async () => {
    const { colorDistance } = await import("./color-kit");
    expect(colorDistance("#112233", "#112233")).toBe(0);
    expect(colorDistance("#112233", "#112234")).toBeLessThan(0.05);
    expect(colorDistance("#112233", "#ee3344")).toBeGreaterThan(0.3);
  });
});

describe("normalizeKitCores — deriva campos legados da proposta vigente", () => {
  it("selecionada > recomendada; legados refletem a paleta dela", async () => {
    const { normalizeKitCores } = await import("./color-kit");
    const c = normalizeKitCores(KIT(1).cores);
    expect(c.primaria).toBe("#7a1f2b");
    expect(c.fundo_escuro).toBe("#241b1e");
    expect(c.selecionada).toBe(1);
    const c0 = normalizeKitCores(KIT(0).cores);
    expect(c0.primaria).toBe("#0e5a5a");
    expect(c0.auxiliares).toEqual(["#d8c9a8"]);
  });
  it("kit legado sem propostas passa intacto", async () => {
    const { normalizeKitCores } = await import("./color-kit");
    const c = normalizeKitCores({ primaria: "#005C60", texto: "#222" });
    expect(c.primaria).toBe("#005C60");
    expect(c.propostas).toBeUndefined();
  });
});

describe("colorDigestForAD — identidade cromática p/ diretor de arte", () => {
  it("leva paleta vigente, personalidade, combos e regras — não só HEX", async () => {
    const { colorDigestForAD } = await import("./color-kit");
    const d = colorDigestForAD(KIT(0));
    expect(d).toContain("#0e5a5a");
    expect(d).toContain("sensorial");
    expect(d).toContain("combinações autorizadas");
    expect(d).toContain("não tonalize");
    const d1 = colorDigestForAD(KIT(1));
    expect(d1).toContain("#7a1f2b");
    expect(d1).not.toContain("#0e5a5a");
    expect(colorDigestForAD({})).toBe("");
  });
  it("kit legado (só papéis top-level) também gera digest", async () => {
    const { colorDigestForAD } = await import("./color-kit");
    const d = colorDigestForAD({ cores: { primaria: "#005C60", fundo_claro: "#f5f0e7", fundo_escuro: "#222c2a", texto: "#222c2a" } });
    expect(d).toContain("primaria #005c60"); // normalizado minúsculo
  });
});

describe("repairKitCores — reparo determinístico", () => {
  it("remove auxiliares inválidos e redundantes, registrando fixes", async () => {
    const { repairKitCores } = await import("./color-kit");
    const { cores, fixes } = repairKitCores({
      auxiliares: ["#aabbcc", "#aabcce", "notacolor", "#dd4400"],
    });
    expect(cores.auxiliares).toEqual(["#aabbcc", "#dd4400"]);
    expect(fixes).toHaveLength(2);
  });
});

describe("validateBrandKit — regras cromáticas", () => {
  it("flaga redundância OKLab e combo fora da proposta", async () => {
    const { validateBrandKit } = await import("./brandkit-prompts");
    const kit = {
      schema_v: "v4",
      cores: {
        primaria: "#112233", auxiliares: ["#112234"],
        propostas: [
          { cores: { primaria: "#112233", fundo_claro: "#f5f5f5", fundo_escuro: "#1c1c1c", texto: "#1c1c1c" },
            combinacoes: [{ fundo: "#1c1c1c", titulos: "#99ff99", textos: "#f5f5f5" }] },
          { cores: { primaria: "#7a1f2b", fundo_claro: "#faf7f0", fundo_escuro: "#241b1e", texto: "#2e2225" } },
        ],
        recomendada: 0,
      },
      combinacoes: [{ contexto: "clara", fundo: "#f5f5f5", titulos: "#112233", textos: "#1c1c1c", destaque: "#112233" }],
      direcao_arte: { fazer: ["x"] },
      fontes: { titulo: "Lora", texto: "Inter" },
    };
    const issues = validateBrandKit(JSON.parse(JSON.stringify(kit)));
    const campos = issues.map((i) => i.campo + i.problema).join("|");
    expect(campos).toContain("redundant");
    expect(campos).toContain("fora da paleta da proposta");
  });
});
