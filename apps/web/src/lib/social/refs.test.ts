import { describe, expect, it } from "vitest";
import { humanizacaoInstr, planReferences, refRolesPrompt } from "./refs";
import type { ManualRefInput } from "./refs";

const ref = (over: Partial<ManualRefInput> = {}): ManualRefInput => ({
  urls: ["https://x/a.png"], uso: "referência enviada", finalidade: "decidir",
  permite_ia: false, obrigatoria: false, ...over,
});

describe("planReferences — hierarquia e destinos", () => {
  it("manual 'decidir' sem modificação é assunto protegido mesmo sem obrigatória", () => {
    const p = planReferences({ manual: [ref()], cap: 5 });
    expect(p.aiUrls).toEqual([]);
    expect(p.protectedIdx).toEqual([0]);
    expect(p.manifest[0].destino).toBe("composite");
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
  it("prioriza o assunto mesmo se a referência estética foi anexada antes", () => {
    const p = planReferences({ manual: [
      ref({ finalidade: "estetica", urls: ["style"] }),
      ref({ finalidade: "pessoa", permite_ia: true, urls: ["subject"] }),
    ], ig: [{ url: "competitor", score: 9, cats: ["equipe"] }], cap: 4 });
    // §14A UCF: IG complementa — manual continua primeiro, IG entra depois.
    expect(p.aiUrls).toEqual(["subject", "style", "competitor"]);
    expect(p.manifest.slice(0, 2).map((e) => e.provider_idx)).toEqual([1, 0]);
  });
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

describe("§14 cenários A–E — ref principal × Instagram × modificação", () => {
  const ig = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ url: `https://ig/${i}.jpg`, cats: ["produto"], score: 5 - i }));
  // Ref principal = foto de produto marcada obrigatória (caso comum do §14)
  const primary = (modifica: boolean) =>
    ref({ urls: ["https://x/principal.png"], finalidade: "produto", permite_ia: modifica, obrigatoria: true });

  it("A: principal obrigatória, IG off, modificação off → camada intacta", () => {
    const p = planReferences({ manual: [primary(false)], cap: 5 });
    expect(p.protectedIdx).toEqual([0]);
    expect(p.aiUrls).toEqual([]); // nada ao modelo; a foto entra por composite
    expect(p.manifest[0].destino).toBe("composite");
  });

  it("B: principal obrigatória, IG on, modificação off → intacta e IG complementa", () => {
    const p = planReferences({ manual: [primary(false)], ig: ig(4), cap: 5 });
    expect(p.protectedIdx).toEqual([0]);
    // §14A UCF: a protegida entra por composite (protagonista intacta)
    // e o IG COMPLEMENTA ambiente/contexto no modelo — nunca a substitui.
    expect(p.aiUrls).toEqual(ig(4).map((g) => g.url));
    expect(p.descartadas).toHaveLength(0);
    expect(p.manifest[0].papel).toBe("produto");
    expect(p.manifest[0].motivo).toMatch(/obrigatória/);
    expect(p.manifest.filter((e) => e.fonte === "manual" && e.destino === "modelo")).toHaveLength(0);
  });

  it("C: principal com modificação, IG off → modelo, primeiro no payload", () => {
    const p = planReferences({ manual: [primary(true)], cap: 5 });
    expect(p.aiUrls[0]).toBe("https://x/principal.png");
    expect(p.manifest[0].destino).toBe("modelo");
    expect(p.manifest[0].provider_idx).toBe(0);
  });

  it("D: principal com modificação, IG on → manual continua IMAGEM 1", () => {
    const p = planReferences({ manual: [primary(true)], ig: ig(4), cap: 5 });
    expect(p.aiUrls[0]).toBe("https://x/principal.png");
    // §14A UCF: IG complementa depois da manual — protagonista mantido.
    expect(p.aiUrls).toHaveLength(5);
    const roles = refRolesPrompt(p.manifest.filter((e) => e.destino === "modelo")
      .sort((a, b) => (a.provider_idx ?? 0) - (b.provider_idx ?? 0)));
    expect(roles).toContain("IMAGEM 1: referência MANUAL");
    expect(roles).toContain("TRANSFORMAÇÃO AUTORIZADA");
    expect(roles).toContain("IMAGEM 2:");
    expect(roles).toContain("Instagram");
  });

  it("E: sem ref principal, IG on → IG preenche o cap inteiro", () => {
    const p = planReferences({ manual: [], ig: ig(4), cap: 5 });
    expect(p.aiUrls).toEqual(ig(4).map((g) => g.url));
    expect(p.manifest.every((e) => e.fonte === "instagram")).toBe(true);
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

describe("protegidasAoModelo — UCF em produção (sem composite)", () => {
  it("ref manual protegida vai ao MODELO com permite_ia=false e motivo de preservação", () => {
    const p = planReferences({
      manual: [ref({ finalidade: "produto", urls: ["https://x/prod.png"] })],
      cap: 5, protegidasAoModelo: true,
    });
    expect(p.protectedIdx).toEqual([]);
    expect(p.aiUrls).toEqual(["https://x/prod.png"]);
    expect(p.manifest[0].destino).toBe("modelo");
    expect(p.manifest[0].permite_ia).toBe(false);
    expect(p.manifest[0].motivo).toContain("preservação");
  });

  it("ref protegida tem prioridade de assunto: fica na frente do IG", () => {
    const p = planReferences({
      manual: [ref({ finalidade: "produto", urls: ["https://x/prod.png"] })],
      ig: [{ url: "https://x/ig.png", cats: ["produto"], score: 9 }],
      cap: 5, protegidasAoModelo: true,
    });
    expect(p.aiUrls[0]).toBe("https://x/prod.png");
    expect(p.aiUrls[1]).toBe("https://x/ig.png");
  });

  it("logo protegida NUNCA vai ao modelo — segue exigindo composite", () => {
    const p = planReferences({
      manual: [ref({ finalidade: "logo", urls: ["https://x/logo.png"] })],
      cap: 5, protegidasAoModelo: true,
    });
    expect(p.protectedIdx).toEqual([0]);
    expect(p.aiUrls).toEqual([]);
    expect(p.manifest[0].destino).toBe("composite");
  });

  it("flag desligada mantém comportamento V4 (composite)", () => {
    const p = planReferences({
      manual: [ref({ finalidade: "produto" })], cap: 5,
    });
    expect(p.protectedIdx).toEqual([0]);
  });
});
