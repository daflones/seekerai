import { describe, expect, it } from "vitest";
import { selectDemoResults } from "./demo-results";

const leads = [{ nome: "Primeiro", bairro: "Centro" }, { nome: "Segundo", bairro: "Centro" }, { nome: "Terceiro", bairro: null }];

describe("public demo result identity", () => {
  it("reverses the displayed order without mutating the response", () => {
    expect(selectDemoResults(leads, [], false, true).map(item => item.lead.nome)).toEqual(["Terceiro", "Segundo", "Primeiro"]);
    expect(leads.map(lead => lead.nome)).toEqual(["Primeiro", "Segundo", "Terceiro"]);
  });
  it("keeps saved results addressable after filtering and reversing", () => {
    const key = selectDemoResults(leads, [], false, false)[1].key;
    const result = selectDemoResults(leads, [key], true, true);
    expect(result).toHaveLength(1);
    expect(result[0].key).toBe(key);
    expect(result[0].lead.nome).toBe("Segundo");
  });
});
