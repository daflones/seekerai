import { describe, expect, it } from "vitest";
import { ACERVO_NICHOS, acervoFor, acervoKit } from "./acervo";

describe("acervo do nicho", () => {
  it("casa a categoria com o nicho certo (específico antes do amplo)", () => {
    const casos: [string | null, string, string | null][] = [
      ["barbearia", "Barbearia", "barbearias"], ["trattoria", "Hamburgueria", "hamburguerias"],
      ["trattoria", "Pizzaria", "pizzarias"], ["trattoria", "Restaurante", "restaurantes"],
      ["carbono", "Estética automotiva", "estetica-automotiva"], ["beleza", "Clínica de estética", "clinicas-de-estetica"],
      ["pet", "Clínica veterinária", "clinicas-veterinarias"], ["pet", "Pet shop", "pet-shops"],
      ["eventos", "Salão de festas", "buffets-e-eventos"], ["padaria", "Padaria e café", "padarias"],
      ["assistencia", "Assistência técnica de celular", "assistencia-tecnica-de-celular"],
      ["corporativo", "Escritório de advocacia", "advocacia"], ["clinica", "Dentista", "clinicas-odontologicas"],
    ];
    for (const [p, c, n] of casos) expect(acervoFor(p, c)?.nicho, c).toBe(n);
  });
  it("paleta ampla sem categoria não chuta nicho", () => {
    expect(acervoFor("clinica", null)).toBeNull();
    expect(acervoFor("varejo", "")).toBeNull();
    expect(acervoFor("barbearia", null)?.nicho).toBe("barbearias");
  });
  it("todo nicho tem movimento completo", () => {
    expect(ACERVO_NICHOS).toHaveLength(46);
    for (const n of ACERVO_NICHOS) {
      const k = acervoKit(n)!;
      if (k.motion === "explode") expect(k.camadas?.length).toBeGreaterThan(4);
      else { expect(k.main, n).toBeTruthy(); expect(k.sats.length + k.fx.length, n).toBeGreaterThanOrEqual(3); }
      expect(k.pins.length, n).toBe(2);
    }
  });
});
