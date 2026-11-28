import { describe, expect, it } from "vitest";
import { EMPTY_OVERRIDES, landingOrder, landingOverridesSchema, ovProps, ovText, parseLandingOverrides } from "./landing-overrides";

describe("overrides do editor visual da landing", () => {
  it("vazio por padrão e rejeita formatos inválidos", () => {
    expect(parseLandingOverrides(null)).toEqual(EMPTY_OVERRIDES);
    expect(parseLandingOverrides({ version: 2 }).order).toEqual([]);
    expect(parseLandingOverrides({ version: 1, order: [], sections: {}, elements: {}, blocks: [] }).version).toBe(1);
  });

  it("valida texto por idioma, estilo sanitizado e blocos", () => {
    const value = {
      version: 1,
      order: ["hero", "custom:blk_abc123"],
      sections: { "sec:hero": { hidden: true, style: { background: "#7c3aed", padding: "40px 20px" } } },
      elements: { "hero.title": { text: { pt: "Novo título" }, style: { fontSize: "52px", fontWeight: 700, textAlign: "left" } } },
      blocks: [{ id: "blk_abc123", type: "cta", i18n: { pt: { title: "Oi", ctaHref: "/cadastro" } } }],
    };
    expect(landingOverridesSchema.safeParse(value).success).toBe(true);
    for (const bad of [
      { ...value, elements: { "hero.title": { text: { pt: "x" }, style: { background: "url(javascript:x)" } } } },
      { ...value, elements: { "Hero.Title": { text: { pt: "x" } } } },
      { ...value, elements: { "hero.title": { text: { xx: "x" } } } },
      { ...value, elements: { "hero.title": { style: { fontSize: "12foo" } } } },
      { ...value, elements: { "hero.title": { style: { color: "expression(1)" } } } },
      { ...value, order: ["hero", "hero", "../admin"] },
      { ...value, blocks: [{ id: "blk_abc123", type: "iframe" }] },
      { ...value, blocks: [{ id: "blk_abc123", type: "cta", i18n: { pt: { ctaHref: "javascript:alert(1)" } } }] },
    ]) {
      expect(landingOverridesSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("ordena seções pelo order e insere blocos novos no fim", () => {
    const ov = parseLandingOverrides({ version: 1, order: ["faq", "hero"], sections: {}, elements: {}, blocks: [{ id: "blk_x1x1", type: "banner" }] });
    const order = landingOrder(ov);
    expect(order[0]).toBe("faq");
    expect(order[1]).toBe("hero");
    expect(order).toContain("custom:blk_x1x1");
    expect(order).toHaveLength(13);
  });

  it("aplica props de elemento com hidden/stile e texto por idioma", () => {
    const ov = parseLandingOverrides({ version: 1, order: [], sections: {}, elements: { "hero.title": { hidden: true, style: { color: "#fff" }, text: { en: "Hello" } } }, blocks: [] });
    const props = ovProps(ov, "hero.title");
    expect(props["data-lid"]).toBe("hero.title");
    expect(props.style?.display).toBe("none");
    expect(props.style?.color).toBe("#fff");
    expect(ovProps(ov, "hero.title", true).style?.display).toBeUndefined();
    expect(ovText(ov, "hero.title", "en", "fallback")).toBe("Hello");
    expect(ovText(ov, "hero.title", "pt", "fallback")).toBe("fallback");
  });

  it("posição livre vira absolute na seção e a seção vira contexto", () => {
    const ov = parseLandingOverrides({
      version: 1, order: [], sections: {}, blocks: [],
      elements: { "hero.title": { pos: { x: 12.5, y: 340, w: 40 } }, "hero.desc": { pos: { x: 0, y: 500 } } },
    });
    const props = ovProps(ov, "hero.title");
    expect(props.style?.position).toBe("absolute");
    expect(props.style?.left).toBe("12.5%");
    expect(props.style?.top).toBe("340px");
    expect(props.style?.width).toBe("40%");
    expect(props.style?.zIndex).toBe(2);
    // zIndex explícito vence o automático
    const ovZ = parseLandingOverrides({ version: 1, order: [], sections: {}, blocks: [],
      elements: { "hero.title": { pos: { x: 0, y: 0 }, style: { zIndex: 9 } } } });
    expect(ovProps(ovZ, "hero.title").style?.zIndex).toBe(9);
    // A seção com filhos posicionados recebe position:relative
    expect(ovProps(ov, "sec:hero").style?.position).toBe("relative");
    // Sem filhos posicionados, a seção não ganha position
    const ov2 = parseLandingOverrides({ version: 1, order: [], sections: {}, blocks: [], elements: {} });
    expect(ovProps(ov2, "sec:hero").style?.position).toBeUndefined();
  });

  it("rejeita pos fora dos limites", () => {
    const base = { version: 1, order: [], sections: {}, blocks: [] } as const;
    for (const pos of [{ x: -1, y: 0 }, { x: 101, y: 0 }, { x: 0, y: -5 }, { x: 0, y: 0, w: 0 }, { x: 0, y: 0, w: 200 }]) {
      expect(landingOverridesSchema.safeParse({ ...base, elements: { "hero.title": { pos } } }).success).toBe(false);
    }
  });
});
