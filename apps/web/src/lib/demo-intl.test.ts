import { describe, expect, it } from "vitest";
import { intlLeadsForQuery, intlDemoPool } from "./demo-intl";

describe("demo internacional (leads ilustrativos)", () => {
  it("devolve pool localizado por idioma e cai no inglês quando não há pool", () => {
    expect(intlDemoPool("en").length).toBeGreaterThan(8);
    expect(intlDemoPool("es")[0].categoria).toBe("Barbería");
    expect(intlDemoPool("pt")).toEqual([]);
  });
  it("prioriza o nicho buscado e completa até 9 resultados", () => {
    const leads = intlLeadsForQuery("en", "Barbearias em New York, NY");
    expect(leads).toHaveLength(9);
    expect(leads[0].niche).toBe("Barbearias");
    expect(leads.slice(0, 3).every((l) => l.niche === "Barbearias")).toBe(true);
    expect(leads.every((l) => l.avaliacao > 0)).toBe(true);
  });
  it("filtra por nicho canônico PT mesmo com a cidade gringa", () => {
    const leads = intlLeadsForQuery("fr", "Restaurantes em Paris");
    expect(leads[0].niche).toBe("Restaurantes");
    expect(leads[0].cidade).toBe("Paris");
  });
  it("nicho sem cobertura devolve o pool por avaliação", () => {
    const leads = intlLeadsForQuery("de", "Açougues em Berlin");
    expect(leads).toHaveLength(9);
    expect(leads.every((l) => l.avaliacao > 0)).toBe(true);
  });
});
