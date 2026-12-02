import { describe, expect, it } from "vitest";
import { humanizacaoInstr, planReferences, refRolesPrompt } from "./refs";
import type { ManualRefInput } from "./refs";

const ref = (over: Partial<ManualRefInput> = {}): ManualRefInput => ({
  urls: ["https://x/a.png"], uso: "referência enviada", finalidade: "decidir",
  permite_ia: false, obrigatoria: false, ...over,
});

describe("planReferences — hierarquia e destinos", () => {
  it("manual 'decidir' vai ao modelo (nunca cai no limbo)", () => {
    const p = planReferences({ manual: [ref()], cap: 5 });
    expect(p.aiUrls).toEqual(["https://x/a.png"]);
    expect(p.papeis).toEqual(["assunto"]);
    expect(p.protectedIdx).toEqual([]);
    expect(p.manifest[0].destino).toBe("modelo");
    expect(p.manifest[0].provider_idx).toBe(0);
  });

  it("obrigatória sem permite_ia → composite, nunca modelo", () => {
    const p = planReferences({
      manual: [ref({ obrigatoria: true, urls: ["https://x/prot.png"] })], cap: 5,
    });
    expect(p.protectedIdx).toEqual([0]);
    expect(p.aiUrls).toEqual([]);
    expect(p.manifest[0].destino).toBe("composite");
  });

  it("obrigatória COM permite_ia vai ao modelo como protagonista", () => {
    const p = planReferences({
      manual: [ref({ obrigatoria: true, permite_ia: true, urls: ["https://x/ed.png", "https://x/orig.png"] })],
      cap: 5,
    });
    expect(p.aiUrls[0]).toBe("https://x/ed.png"); // melhor versão primeiro
    expect(p.papeis[0]).toBe("assunto_principal");
    expect(p.manifest[0].permite_ia).toBe(true);
  });

  it("finalidade protegida (produto) sem permite_ia → composite", () => {
    const p = planReferences({ manual: [ref({ finalidade: "produto" })], cap: 5 });
    expect(p.protectedIdx).toEqual([0]);
  });

  it("finalidade estética vai ao modelo mesmo sem permite_ia", () => {
    const p = planReferences({ manual: [ref({ finalidade: "estetica" })], cap: 5 });
    expect(p.aiUrls).toEqual(["https://x/a.png"]);
    expect(p.papeis).toEqual(["estetica"]);
  });
});

describe("planReferences — capacidade e ordem", () => {
  const ig = (n: number, base = 5) =>
    Array.from({ length: n }, (_, i) => ({ url: `https://ig/${i}.jpg`, cats: ["produto"], score: base - i }));

  it("ordem: manuais → espécime → IG; IG nunca desloca manual", () => {
    const p = planReferences({
      manual: [ref({ finalidade: "estetica", urls: ["https://x/m.png"] })],
      ig: ig(4), typoSpecUrl: "https://x/spec.png", cap: 4,
    });
    expect(p.aiUrls).toEqual(["https://x/m.png", "https://x/spec.png", "https://ig/0.jpg", "https://ig/1.jpg"]);
    expect(p.descartadas).toHaveLength(2);
    expect(p.descartadas[0].motivo).toMatch(/capacidade/);
    expect(p.manifest.find((e) => e.fonte === "especime_tipografico")?.provider_idx).toBe(1);
  });

  it("manuais acima do cap continuam todas no modelo", () => {
    const p = planReferences({
      manual: Array.from({ length: 6 }, (_, i) => ref({ finalidade: "estetica", urls: [`https://x/m${i}.png`] })),
      ig: ig(3), cap: 4,
    });
    expect(p.aiUrls.slice(0, 6)).toEqual(Array.from({ length: 6 }, (_, i) => `https://x/m${i}.png`));
    expect(p.aiUrls).toHaveLength(6); // IG descartada por completo
    expect(p.descartadas).toHaveLength(3);
  });

  it("sem refs → plano vazio", () => {
    const p = planReferences({ manual: [], cap: 5 });
    expect(p.aiUrls).toEqual([]);
    expect(refRolesPrompt(p.manifest)).toBe("");
  });
});

describe("refRolesPrompt + humanizacaoInstr", () => {
  it("numera imagens e marca manual como protagonista", () => {
    const txt = refRolesPrompt([
      { papel: "assunto_principal", fonte: "manual", permite_ia: false },
      { papel: "referencia_instagram", fonte: "instagram" },
    ]);
    expect(txt).toContain("IMAGEM 1");
    expect(txt).toContain("IMAGEM 2");
    expect(txt).toContain("MANUAL");
    expect(txt).toContain("Instagram");
  });

  it("permite_ia=true gera instrução de transformação com preservação", () => {
    const txt = refRolesPrompt([
      { papel: "produto", fonte: "manual", permite_ia: true },
    ]);
    expect(txt).toContain("TRANSFORMAÇÃO AUTORIZADA");
    expect(txt).toContain("Preserve: identidade, formato");
    expect(txt).toContain("EVOLUÇÃO");
  });

  it("permite_ia=false pede preservação sem transformação", () => {
    const txt = refRolesPrompt([
      { papel: "pessoa", fonte: "manual", permite_ia: false },
    ]);
    expect(txt).not.toContain("TRANSFORMAÇÃO AUTORIZADA");
    expect(txt).toContain("identidade facial");
  });

  it("humanizacao priorizar/nunca geram instrução; auto não", () => {
    expect(humanizacaoInstr("priorizar")).toMatch(/HUMANIZADA/);
    expect(humanizacaoInstr("nunca")).toMatch(/NÃO adicione pessoas/);
    expect(humanizacaoInstr("auto")).toBe("");
    expect(humanizacaoInstr(undefined)).toBe("");
  });
});
