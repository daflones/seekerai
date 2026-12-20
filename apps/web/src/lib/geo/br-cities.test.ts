import { describe, expect, it } from "vitest";
import { findCity, loadBrCities, searchCities } from "./br-cities";

describe("municípios do Brasil", () => {
  it("acha a cidade e o estado pelo que a pessoa digita", async () => {
    const list = await loadBrCities();
    expect(list.length).toBeGreaterThan(5500);
    const cabo = findCity(list, "cabo frio");
    expect(cabo?.label).toBe("Cabo Frio, RJ");
    expect(cabo?.lat).toBeCloseTo(-22.88, 1);
    expect(findCity(list, "Votuporanga, SP")?.uf).toBe("SP");
    expect(findCity(list, "sao paulo")?.capital).toBe(true);
    expect(searchCities(list, "cabo fr")[0]?.label).toBe("Cabo Frio, RJ");
    expect(searchCities(list, "bom jesus").length).toBeGreaterThan(3);
    expect(searchCities(list, "bom jesus pi").every((c) => c.uf === "PI")).toBe(true);
    expect(searchCities(list, "x")).toEqual([]);
  });
});
