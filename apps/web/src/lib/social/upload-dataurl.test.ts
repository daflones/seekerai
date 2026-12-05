import { describe, expect, it, vi } from "vitest";
import { uploadDataUrl } from "./pipeline";

vi.mock("./ai", async (load) => ({
  ...await load<typeof import("./ai")>(),
  getAppSetting: (_: string, fb: unknown) => fb,
  getSecret: () => null,
}));
vi.mock("./designrefs", () => ({ researchDesignRefs: async () => null }));
vi.mock("./fonts", () => ({ loadArtFonts: () => [] }));

// Regressão da causa raiz real do "Maximum call stack size exceeded":
// uploadDataUrl usava `String.match(/(.+)$/)` sobre o data URL inteiro —
// em strings de vários MB o motor de regex do V8 estoura a pilha interna.
// O caminho agora é startsWith/indexOf/slice (linear, sem backtracking).
function fakeAdmin() {
  const uploads: { path: string; size: number; contentType?: string }[] = [];
  const admin = {
    storage: { from: () => ({
      upload: (path: string, buf: Buffer, o?: { contentType?: string }) => {
        uploads.push({ path, size: buf.length, contentType: o?.contentType });
        return {};
      },
      getPublicUrl: (path: string) => ({ data: { publicUrl: `pub://${path}` } }),
    }) },
  };
  return { admin: admin as never, uploads };
}

describe("uploadDataUrl", () => {
  it("faz upload de data URL válido e devolve a URL pública", async () => {
    const { admin, uploads } = fakeAdmin();
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const url = await uploadDataUrl(admin, `data:image/png;base64,${png.toString("base64")}`, "x/y.png");
    expect(url).toBe("pub://x/y.png");
    expect(uploads[0]).toMatchObject({ path: "x/y.png", size: 8 });
  });

  it("recusa entrada que não é data URL de imagem", async () => {
    const { admin, uploads } = fakeAdmin();
    expect(await uploadDataUrl(admin, "https://x/y.png", "x.png")).toBeNull();
    expect(await uploadDataUrl(admin, "data:application/json;base64,e30=", "x.png")).toBeNull();
    expect(uploads).toHaveLength(0);
  });

  it("processa data URL de vários MB sem estourar a pilha (RangeError)", async () => {
    const { admin, uploads } = fakeAdmin();
    // ~6 MB de base64 — mesma ordem do payload real que crashava em job.
    const big = Buffer.alloc(4_500_000, 0xab);
    const url = await uploadDataUrl(admin, `data:image/png;base64,${big.toString("base64")}`, "big.png");
    expect(url).toBe("pub://big.png");
    expect(uploads[0].size).toBe(4_500_000);
  });
});
