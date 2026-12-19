import { describe, expect, it } from "vitest";
import { NICHE_DIRECTIONS } from "../art-direction";
import { NICHE_STRUCTURES, STRUCTURES, composeBlueprint } from "./blueprints";
import { planPage } from "./template-site";
import type { SiteConfig } from "@/lib/sites";

const key = (paleta: string, seed: number) => {
  const dirs = NICHE_DIRECTIONS[paleta];
  const b = composeBlueprint({ paleta, slug: "loja-x", seed });
  return `${dirs[seed % dirs.length]}|${b.estrutura}|${b.slots.map((s) => s.variant).join(",")}`;
};

describe("estruturas de página", () => {
  it("todo nicho com direções tem estruturas válidas", () => {
    for (const n of Object.keys(NICHE_DIRECTIONS)) {
      expect(NICHE_STRUCTURES[n], n).toBeDefined();
      for (const e of NICHE_STRUCTURES[n]) expect(STRUCTURES[e], `${n}→${e}`).toBeDefined();
    }
  });

  it("15 versões de um estabelecimento saem todas diferentes", () => {
    for (const n of Object.keys(NICHE_STRUCTURES)) {
      const set = new Set(Array.from({ length: 15 }, (_, s) => key(n, s)));
      expect(set.size, n).toBe(15);
    }
  });

  it("mesma versão = mesma página", () => {
    expect(composeBlueprint({ paleta: "cafe", slug: "a", seed: 3 })).toEqual(composeBlueprint({ paleta: "cafe", slug: "a", seed: 3 }));
  });
});

const base = (over: Partial<SiteConfig> = {}): SiteConfig => ({
  tipo: "beleza", nome: "Casa", marca: "Casa", contato: { telefone: "11 99999-0000", endereco: "Rua A, 1" },
  servicos: [], fotos: { hero: "h.jpg", galeria: [] }, booking: { slotMin: 30, diasFuturos: 14, antecedenciaMin: 30 }, ...over,
} as SiteConfig);

describe("planejamento sem seção vazia nem repetida", () => {
  const all = Object.values(STRUCTURES).flatMap((s) => s.slots.map((x) => ({ kind: x.kind, variant: (x.variants ?? ["x"])[0] })));

  it("sem dados, só sobram topo, contato e rodapé", () => {
    const kinds = planPage(base(), all, { booking: false, cta: false }).map((p) => p.kind);
    expect(new Set(kinds)).toEqual(new Set(["topbar", "hero", "contact", "footer"]));
  });

  it("cada foto aparece uma vez e a do topo não se repete", () => {
    const galeria = Array.from({ length: 30 }, (_, i) => `g${i}.jpg`);
    const plan = planPage(base({ fotos: { hero: "h.jpg", galeria: ["h.jpg", ...galeria] }, historia: { titulo: "T", paragrafos: ["p"] } }), all, { booking: false, cta: true });
    const fotos = plan.flatMap((p) => p.photos);
    expect(new Set(fotos).size).toBe(fotos.length);
    expect(fotos).not.toContain("h.jpg");
  });

  it("diferenciais aparecem uma vez só (checklist do sobre ou seção própria)", () => {
    const cfg = base({ diferenciais: ["Atendimento rápido", "Produtos naturais", "Centro da cidade"], historia: { titulo: "T", paragrafos: ["p"] }, fotos: { hero: "h.jpg", galeria: ["a", "b", "c"] } });
    const plan = planPage(cfg, [{ kind: "about", variant: "photo-checklist" }, { kind: "features", variant: "numbered" }], { booking: false, cta: false });
    expect(plan.map((p) => p.kind)).toEqual(["about"]);
  });

  it("uma oferta vira faixa, não seção de um card só", () => {
    const plan = planPage(base({ ofertas: [{ titulo: "Combo" }] }), [{ kind: "offers", variant: "auto" }], { booking: false, cta: false });
    expect(plan[0].variant).toBe("ribbon");
  });

  it("depoimentos curtos demais não viram seção", () => {
    const cfg = base({ avaliacoes: { nota: 5, total: 3, fonte: "Google", itens: [{ autor: "A", texto: "Top!" }] } });
    expect(planPage(cfg, [{ kind: "reviews", variant: "cards" }], { booking: false, cta: false })).toEqual([]);
  });

  it("sem fotos boas do Instagram, sobre e chamada usam o acervo do nicho e a reserva fica fora", () => {
    const cfg = base({ historia: { titulo: "T", paragrafos: ["p"] }, fotos: { reserva: "fraca.jpg", galeria: [] }, igFeed: ["fraca.jpg"] });
    const stock = ["acervo/hero.webp", "acervo/ambiente.webp"];
    const plan = planPage(cfg, [{ kind: "about", variant: "statement" }, { kind: "cta", variant: "photo" }, { kind: "gallery", variant: "masonry" }], { booking: false, cta: true, stock });
    expect(plan.map((p) => p.kind)).toEqual(["about", "cta"]);
    expect(plan[0].photos).toEqual(stock);
    expect(plan[1].photos).toEqual(["acervo/ambiente.webp"]);
    expect(plan.flatMap((p) => p.photos)).not.toContain("fraca.jpg");
  });
});
