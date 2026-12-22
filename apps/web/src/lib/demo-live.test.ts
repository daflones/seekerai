import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./auth/config", () => ({ supabasePublicConfig: () => ({ url: "https://db.example", key: "anon" }) }));
import { cityFromAddress, liveDemoSearch, toDemoPlace } from "./demo-live";

const place = { id: "1", nome: "Barton Barbers", endereco: "1 Barton Rd, Manchester M32 8DN, Reino Unido", categoria: "Barbearia", avaliacao: 4.9 };

describe("busca real da demonstração", () => {
  beforeEach(() => { vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "s"); vi.stubEnv("GEN_SERVICE_URL", "https://gen.example"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("só diz que fica na cidade quando o endereço confirma", () => {
    expect(cityFromAddress(place.endereco, "manchester, UK")).toBe("manchester");
    expect(cityFromAddress("2 High St, Salford M5, UK", "Manchester")).toBeNull();
    expect(toDemoPlace({ endereco: "x" }, "Manchester")).toBeNull();
  });
  it("cai na edge quando o gen-service falha e guarda em cache", async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 502 }))
      .mockResolvedValueOnce(Response.json({ resultados: [place] }));
    vi.stubGlobal("fetch", f);
    const q = { niche: "Barbearias", city: "Manchester", region: "GB" };
    expect((await liveDemoSearch(q))[0]).toMatchObject({ nome: "Barton Barbers", cidade: "Manchester", categoria: null });
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ query: "Barbershops in Manchester, United Kingdom", regionCode: "GB" });
    await liveDemoSearch(q);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("tenta a outra chave de servidor quando a primeira não é reconhecida", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "outra");
    const f = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(Response.json({ resultados: [place] }));
    vi.stubGlobal("fetch", f);
    await liveDemoSearch({ niche: "Barbearias", city: "Bristol", region: "GB" });
    expect(f.mock.calls.map((c) => c[0])).toEqual(Array(2).fill("https://gen.example/places-search"));
    expect(f.mock.calls[0][1].headers["x-seeker-demo"]).not.toBe(f.mock.calls[1][1].headers["x-seeker-demo"]);
  });
  it("falha em vez de inventar resultado", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await expect(liveDemoSearch({ niche: "Barbearias", city: "Leeds", region: "GB" })).rejects.toThrow("HTTP 500");
  });
});
