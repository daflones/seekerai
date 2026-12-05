import { describe, expect, it } from "vitest";
import {
  buildDesignSelection, negativosDigest, scoreDesignRef, selectDesignRefs,
  tipoConteudoAlvo, type DesignRef,
} from "./reflibrary";
import { planReferences, type DesignRefInput } from "./refs";

const ref = (o: Partial<DesignRef> = {}): DesignRef => ({
  id: o.id ?? "r1", nome: o.nome ?? "ref", arquivo: o.arquivo ?? "https://x.test/a.png",
  polaridade: o.polaridade ?? "positiva", status: o.status ?? "aprovada",
  nichos: o.nichos ?? [], linguagem: o.linguagem ?? [], personalidade: o.personalidade ?? [],
  tipo_conteudo: o.tipo_conteudo ?? [], formato: o.formato ?? [],
  composicao: o.composicao ?? "assimétrica", densidade_texto: o.densidade_texto ?? "baixa",
  tipografia: o.tipografia ?? "serifada", fotografia: o.fotografia ?? "humanizada",
  elementos: o.elementos ?? [], intensidade_grafica: o.intensidade_grafica ?? "baixa",
  cromatica: o.cromatica ?? "", humanizacao: o.humanizacao ?? "ausente",
  cta: o.cta ?? "ausente",
  pontos_fortes: o.pontos_fortes ?? [], principios: o.principios ?? ["hierarquia clara"],
  evitar: o.evitar ?? [], uso_count: o.uso_count ?? 0, ultimo_uso: null,
});

const ctx = {
  nicho: "restaurante de frutos do mar",
  objetivo: "promoção do almoço de sábado",
  personalidade: "acolhedora e contemporânea",
  formato: "feed",
  humanizacao: "auto",
  textoLen: 80,
};

describe("tipoConteudoAlvo — vocabulário de social media", () => {
  it("classifica oferta como comercial", () => {
    expect(tipoConteudoAlvo("promoção do rodízio")).toContain("comercial");
  });
  it("classifica dica como educativo", () => {
    expect(tipoConteudoAlvo("dica de harmonização")).toContain("educativo");
  });
});

describe("selectDesignRefs — ranking por características", () => {
  it("nicho compatível vence genérica", () => {
    const gastro = ref({ id: "g", nichos: ["gastronomia", "restaurante"] });
    const generica = ref({ id: "x", nichos: [] });
    const picks = selectDesignRefs([generica, gastro], ctx);
    expect(picks[0].ref.id).toBe("g");
  });
  it("cross-nicho funciona: ref de estética pode orientar gastronomia", () => {
    const estetica = ref({ id: "e", nichos: ["estetica"], tipo_conteudo: ["comercial"], personalidade: ["acolhedora"] });
    const picks = selectDesignRefs([estetica], { ...ctx, nicho: "advocacia" });
    expect(picks.length).toBe(1);
  });
  it("anti-repetição: ref usada recentemente pela marca perde a principal", () => {
    const a = ref({ id: "a", nichos: ["restaurante"] });
    const b = ref({ id: "b", nichos: ["restaurante"], composicao: "central" });
    const picks = selectDesignRefs([a, b], { ...ctx, recentIds: new Set(["a"]) });
    expect(picks[0].ref.id).toBe("b");
  });
  it("limite máximo de 2 por padrão e respeita max", () => {
    const many = ["a", "b", "c"].map((id) => ref({ id, nichos: ["restaurante"], composicao: id }));
    expect(selectDesignRefs(many, ctx).length).toBeLessThanOrEqual(2);
    expect(selectDesignRefs(many, { ...ctx, max: 1 }).length).toBe(1);
    expect(selectDesignRefs(many, { ...ctx, max: 3 }).length).toBeLessThanOrEqual(3);
  });
  it("sem aderência → sem seleção", () => {
    const off = ref({ id: "o", densidade_texto: "alta", formato: ["story"], humanizacao: "protagonista" });
    const picks = selectDesignRefs([off], { ...ctx, humanizacao: "nunca", nicho: "odontologia", objetivo: "x", textoLen: 40 });
    expect(picks.length).toBe(0);
  });
});

describe("buildDesignSelection — polaridades", () => {
  it("negativas nunca viram imagem; viram texto 'evite'", () => {
    const pos = ref({ id: "p", nichos: ["restaurante"] });
    const neg = ref({ id: "n", polaridade: "negativa", evitar: ["excesso de texto"] });
    const sel = buildDesignSelection({ positivas: [pos], negativas: [neg] }, ctx)!;
    expect(sel.urls).toEqual([pos.arquivo]);
    expect(sel.evitarDigest).toContain("excesso de texto");
  });
  it("biblioteca vazia devolve null", () => {
    expect(buildDesignSelection({ positivas: [], negativas: [] }, ctx)).toBeNull();
  });
  it("digest diz o que aproveitar e o que não reproduzir", () => {
    const pos = ref({ id: "p", nichos: ["restaurante"], principios: ["respiro"], evitar: ["layout exato"] });
    const sel = buildDesignSelection({ positivas: [pos], negativas: [] }, ctx)!;
    expect(sel.digest).toContain("PRINCIPAL");
    expect(sel.digest).toContain("respiro");
    expect(sel.digest).toContain("layout exato");
    expect(sel.digest).toContain("nunca O QUE");
  });
  it("audit registra id, papel e motivo", () => {
    const sel = buildDesignSelection({ positivas: [ref({ id: "p", nichos: ["restaurante"] })], negativas: [] }, ctx)!;
    expect(sel.audit[0]).toMatchObject({ id: "p", papel: "principal" });
    expect(sel.audit[0].motivo.length).toBeGreaterThan(0);
  });
});

describe("planReferences — design refs ocupam só capacidade livre", () => {
  const manual = { urls: ["https://x.test/m.png"], uso: "u", finalidade: "produto", permite_ia: true, obrigatoria: false };
  const d = (id: string): DesignRefInput => ({ url: `https://x.test/${id}.png`, papel: `referencia_design_${id}`, id, motivo: "m" });

  it("design entra depois de manual/espécime/IG", () => {
    const p = planReferences({
      manual: [manual],
      ig: [{ url: "https://x.test/ig.png", cats: [], score: 5 }],
      typoSpecUrl: "https://x.test/spec.png",
      design: [d("p"), d("c")],
      cap: 6,
    });
    const fonts = p.manifest.map((m) => m.fonte);
    expect(p.aiUrls.indexOf("https://x.test/m.png")).toBeLessThan(p.aiUrls.indexOf("https://x.test/p.png"));
    expect(p.aiUrls.indexOf("https://x.test/ig.png")).toBeLessThan(p.aiUrls.indexOf("https://x.test/p.png"));
    expect(fonts).toContain("design_lib");
  });

  it("design selecionada tem vagas garantidas — reais vencem na ordem, não no descarte", () => {
    // §16: antes as design-refs eram SEMPRE descartadas quando manual+
    // spec+IG esgotavam o cap — chegavam ao avaliador mas nunca ao
    // gerador. Agora recebem até 2 vagas próprias, depois das reais.
    const p = planReferences({
      manual: [manual, { ...manual, urls: ["https://x.test/m2.png"] }],
      ig: [],
      design: [d("p"), d("c")],
      cap: 2,
    });
    const design = p.manifest.filter((m) => m.fonte === "design_lib");
    expect(design.every((m) => m.destino === "modelo")).toBe(true);
    // Reais primeiro no payload; design ao final.
    expect(p.aiUrls.slice(0, 2)).toEqual(["https://x.test/m.png", "https://x.test/m2.png"]);
    expect(p.aiUrls.indexOf("https://x.test/p.png")).toBe(2);
  });

  it("ref de design nunca vai para composite", () => {
    const p = planReferences({ manual: [], design: [d("p")], cap: 5 });
    expect(p.protectedIdx).toEqual([]);
    expect(p.manifest[0].fonte).toBe("design_lib");
    expect(p.manifest[0].destino).toBe("modelo");
  });
});
