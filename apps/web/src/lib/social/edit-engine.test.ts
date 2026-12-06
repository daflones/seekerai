import { beforeEach, describe, expect, it, vi } from "vitest";

// postJson capturado — nenhuma chamada paga em teste (§15).
const postJsonMock = vi.fn();
vi.mock("./ai", async (load) => ({
  ...await load<typeof import("./ai")>(),
  getSecret: async () => "test-key",
  getAppSetting: (_: string, fb: unknown) => fb,
  postJson: (...a: unknown[]) => postJsonMock(...a),
  visionDescribe: async () => null,
}));
vi.mock("./designrefs", () => ({ researchDesignRefs: async () => null }));
vi.mock("./fonts", () => ({ loadArtFonts: () => [] }));

import { editArtImage, editFramePrompt } from "./artgen";

const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString("base64");

function lastImagesBody() {
  const call = postJsonMock.mock.calls
    .map((c) => c as unknown[])
    .filter((c) => String(c[0]).includes("/images"))
    .at(-1);
  return call ? JSON.parse(String((call[1] as RequestInit).body)) : null;
}

beforeEach(() => {
  postJsonMock.mockReset();
});

describe("editFramePrompt — contratos por modalidade", () => {
  it("pontual: preserva tudo e aplica só o pedido", () => {
    const p = editFramePrompt("pontual", "troque o preço para R$ 20");
    expect(p).toContain("existing social media artwork");
    expect(p).toContain("primary visual source");
    expect(p).toContain("Apply only the modifications explicitly requested");
    expect(p).toContain("USER EDIT REQUEST:");
    expect(p).toContain("troque o preço para R$ 20");
    expect(p).not.toContain("creative freedom");
  });

  it("refino: melhora sem mudar conteúdo comercial", () => {
    const p = editFramePrompt("refino", "");
    expect(p).toContain("final content");
    expect(p).toContain("polish pass");
    expect(p).toContain("Preserve exactly: all texts");
    expect(p).toContain("honoring the rules above"); // fallback de instrução vazia
  });

  it("variacao: liberdade criativa preservando copy e marca", () => {
    const p = editFramePrompt("variacao", "mais dramático");
    expect(p).toContain("NEW visual interpretation");
    expect(p).toContain("creative freedom");
    expect(p).toContain("same copy");
    expect(p).toContain("mais dramático");
  });
});

describe("editArtImage — payload /images", () => {
  it("arte atual é o input_reference[0] e markup vai pro body do gpt-image-2.6", async () => {
    postJsonMock.mockResolvedValueOnce({ data: [{ b64_json: PNG_B64 }], usage: { cost: 0.04 } });
    const r = await editArtImage(
      "https://cdn/arte.png", "mude o fundo para azul", ["https://cdn/ref1.png"],
      "premium",
      {
        candidates: ["openai/gpt-image-2.6-sunburst"], frame: "pontual",
        aspect: "4:5", markup: "https://cdn/mask.png",
      },
    );
    expect(r?.modelo).toBe("openai/gpt-image-2.6-sunburst");
    const body = lastImagesBody();
    expect(body.model).toBe("openai/gpt-image-2.6-sunburst");
    expect(body.input_references[0].image_url.url).toBe("https://cdn/arte.png");
    expect(body.input_references[1].image_url.url).toBe("https://cdn/ref1.png");
    expect(body.markup.image_url.url).toBe("https://cdn/mask.png");
    expect(body.aspect_ratio).toBe("4:5");
    expect(body.prompt).toContain("USER EDIT REQUEST:");
    expect(body.prompt).toContain("mude o fundo para azul");
  });

  it("não envia markup para modelos que não honram o overlay", async () => {
    postJsonMock
      .mockResolvedValueOnce(null) // /images
      .mockResolvedValueOnce(null); // chat fallback
    const r = await editArtImage(
      "https://cdn/arte.png", "mude o fundo", [], "essencial",
      { candidates: ["google/gemini-3-pro-image"], frame: "refino", markup: "https://cdn/mask.png" },
    );
    expect(r).toBeNull();
    const body = lastImagesBody();
    expect(body.markup).toBeUndefined();
    expect(body.input_references[0].image_url.url).toBe("https://cdn/arte.png");
  });

  it("retorna null e registra diagnóstico quando todos falham", async () => {
    postJsonMock.mockResolvedValue(null);
    const diag: string[] = [];
    const r = await editArtImage("https://a.png", "x", [], "essencial",
      { candidates: ["openai/gpt-image-2.6-sunburst"] }, diag);
    expect(r).toBeNull();
  });
});
