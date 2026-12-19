import { describe, expect, it } from "vitest";
import { acervoFor } from "./acervo";

describe("acervo do nicho", () => {
  it("barbearia pela paleta, hamburgueria pela categoria", () => {
    expect(acervoFor("barbearia")?.nicho).toBe("barbearias");
    expect(acervoFor("trattoria", "Hamburgueria")?.nicho).toBe("hamburguerias");
    expect(acervoFor("trattoria", "Pizzaria")).toBeNull();
    expect(acervoFor("clinica", "Clínica odontológica")).toBeNull();
  });
});
