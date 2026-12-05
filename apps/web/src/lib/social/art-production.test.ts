import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatText, visionDescribe } from "./ai";
import { genArtImage } from "./artgen";
import { resolveEvalConfig, runGenArt, wsSettingLocal } from "./pipeline";

vi.mock("./ai", async (load) => ({
  ...await load<typeof import("./ai")>(),
  getAppSetting: (_: string, fallback: unknown) => fallback,
  getSecret: () => null,
  chatText: vi.fn(),
  visionDescribe: vi.fn(),
}));
vi.mock("./artgen", async (load) => ({
  ...await load<typeof import("./artgen")>(),
  genArtImage: vi.fn(),
}));
vi.mock("./designrefs", () => ({ researchDesignRefs: async () => null }));
vi.mock("./fonts", () => ({ loadArtFonts: () => [] }));

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("compõe e avalia os PNGs finais do carrossel, com a foto protegida mesmo sem zona proposta", async () => {
  const fixture = process.env.SOCIAL_QA_PHOTO;
  const photo = fixture ? await readFile(fixture) : await sharp({
    create: { width: 120, height: 100, channels: 3, background: "#cc6633" },
  }).png().toBuffer();
  const bg = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#faf1dc" } }).png().toBuffer();
  const subject = "https://fixture.test/original.png";
  const background = "https://fixture.test/background.png";
  const files = new Map<string, Buffer>([[subject, photo], [background, bg]]);
  vi.stubGlobal("fetch", async (url: string) => {
    const buf = files.get(url);
    if (!buf) throw Error("unexpected request");
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/png" } });
  });
  const admin = { storage: { from: () => ({
    upload: (path: string, buf: Buffer) => { files.set(path, buf); return {}; },
    getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
  }) } } as unknown as Parameters<typeof runGenArt>[0]["admin"];
  vi.mocked(chatText).mockResolvedValue({ modelo: "fixture", content: JSON.stringify({
    briefing: "campanha editorial", textos: [{ role: "title", x: 6, y: 12, w: 40, size: 98, color: "#142f37" }],
  }) });
  vi.mocked(genArtImage).mockResolvedValue({ modelo: "fixture", url: background, costUsd: 0 });
  vi.mocked(visionDescribe).mockResolvedValue({ modelo: "fixture", content: '{"total":8,"critical":[],"fixes":[]}' });
  const params: Parameters<typeof runGenArt>[0] = {
    admin, ws: { id: "qa", user_id: "qa", nome: "QA", lead_id: null, instagram: null, status: "", preferencias: {}, dados: {} },
    kit: null, lead: null, diag: null, formato: "carousel", W: 400, H: 500, slideCount: 2,
    slidesCopy: [{ title: "Sal e brasa." }, { title: "À mesa." }], copy: { objetivo: "Apresentar o prato" },
    palette: { bg: "#faf1dc", fg: "#142f37", accent: "#cc6633" }, fontTitle: "Inter", fontBody: "Inter",
    refEntries: [{ original: subject, urls: [subject], uso: "prato", finalidade: "decidir", obrigatoria: false, permite_ia: false }],
    tier: "premium", target: 8, maxAttempts: 1, modeloTrail: [], userId: "qa", renderRef: "offline", usarLogo: false,
  };
  const a = await runGenArt(params);
  const b = await runGenArt({ ...params, renderRef: "offline-ig", igRefs: [{ url: "https://fixture.test/other.png", cats: ["produto"], score: 5 }] });
  expect(b.images).toHaveLength(2);
  for (const [i, url] of b.images.entries()) {
    expect(vi.mocked(visionDescribe).mock.calls.some(([, inputs]) => inputs[0] === url && inputs[1] === subject)).toBe(true);
    const png = files.get(url)!;
    expect(png.equals(files.get(a.images[i])!)).toBe(true);
    expect(b.spec.slides[i].layers.some((l) => l.src === subject)).toBe(true);
    expect((await sharp(png).metadata()).height).toBe(500);
    if (!fixture) {
      const pixel = await sharp(png).extract({ left: 300, top: 250, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
      expect([...pixel]).toEqual([204, 102, 51]);
    }
    if (fixture && process.env.SOCIAL_QA_OUTPUT && i === 0) await writeFile(process.env.SOCIAL_QA_OUTPUT, png);
  }
  // Manual protegida nunca vai ao modelo — entra por composite.
  // §14A UCF: o IG COMPLEMENTA ambiente/contexto mesmo com a protegida
  // presente (a manual continua protagonista via camada intacta).
  expect(vi.mocked(genArtImage).mock.calls.every(([, urls]) => !urls.includes(subject))).toBe(true);
  expect(vi.mocked(genArtImage).mock.calls.some(([, urls]) => urls.includes("https://fixture.test/other.png"))).toBe(true);
  const transform = { ...params, refEntries: [{ ...params.refEntries[0], permite_ia: true }], skipLayerize: true };
  const instagram = [{ url: "https://fixture.test/instagram.png", cats: ["ambiente"], score: 5 }];
  for (const [refs, expected] of [
    [undefined, [subject]], [instagram, [subject, instagram[0].url]],
  ] as const) {
    await runGenArt({ ...transform, igRefs: refs });
    expect(vi.mocked(genArtImage).mock.lastCall?.[1]).toEqual(expected);
    expect(vi.mocked(visionDescribe).mock.lastCall?.[1]).toEqual([background, subject]);
  }
  await runGenArt({ ...transform, refEntries: [], igRefs: instagram });
  expect(vi.mocked(genArtImage).mock.lastCall?.[1]).toEqual([instagram[0].url]);
  expect(vi.mocked(visionDescribe).mock.lastCall?.[1]).toEqual([background]);
  vi.mocked(visionDescribe).mockResolvedValue({ modelo: "fixture", content: '{"total":9.9,"critical":["produto trocado"],"fixes":[]}' });
  await expect(runGenArt(params)).rejects.toThrow(/revisão/);
});


describe("resolveEvalConfig — controle independente (§2)", () => {
  it("auto + modo_teste = sem avaliação (padrão econômico)", () => {
    const c = resolveEvalConfig({ modoTeste: true });
    expect(c.evalOn).toBe(false);
    expect(c.refineOn).toBe(false);
  });
  it("auto fora de teste avalia e refina até o teto", () => {
    const c = resolveEvalConfig({ modoTeste: false });
    expect(c.evalOn).toBe(true);
    expect(c.refineOn).toBe(true);
    expect(c.maxRefines).toBe(2);
  });
  it("sempre avalia mesmo em modo_teste", () => {
    expect(resolveEvalConfig({ modoTeste: true, evalMode: "sempre" }).evalOn).toBe(true);
  });
  it("nunca desliga tudo", () => {
    const c = resolveEvalConfig({ modoTeste: false, evalMode: "nunca" });
    expect(c.evalOn).toBe(false);
    expect(c.refineOn).toBe(false);
  });
  it("avaliação sem refinamento (refine_mode=nao)", () => {
    const c = resolveEvalConfig({ evalMode: "sempre", refineMode: "nao" });
    expect(c.evalOn).toBe(true);
    expect(c.refineOn).toBe(false);
  });
  it("teto de refinamentos e reavaliação desligável", () => {
    const c = resolveEvalConfig({ maxRefines: 1, reEval: "nao" });
    expect(c.maxRefines).toBe(1);
    expect(c.reEval).toBe(false);
  });
});

describe("wsSettingLocal — settings com escopo de workspace", () => {
  it("lê preferencias.settings quando presente", () => {
    const ws = { preferencias: { settings: { social_prompt_v: "v4" } } };
    expect(wsSettingLocal(ws, "social_prompt_v")).toBe("v4");
  });
  it("undefined sem override → cai no app_settings", () => {
    const ws = { preferencias: { usar_logo: true } };
    expect(wsSettingLocal(ws, "social_prompt_v")).toBeUndefined();
    expect(wsSettingLocal(null, "social_prompt_v")).toBeUndefined();
    expect(wsSettingLocal({ preferencias: { settings: "x" } }, "k")).toBeUndefined();
  });
});
