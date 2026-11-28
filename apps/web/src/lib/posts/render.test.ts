import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import { buildSpec, cleanTxt, elRect, pickLayout, sanitizePalette, sanitizeSpec } from "./layout";

describe("post render helpers", () => {
  it("sanitiza a paleta vinda da IA", () => {
    expect(sanitizePalette({ bg: "#101010", fg: "#ffffff", accent: "#ff8800" }))
      .toEqual({ bg: "#101010", fg: "#ffffff", accent: "#ff8800" });
    const fb = sanitizePalette({ bg: "red", fg: "url(x)", accent: "#12345" });
    expect(fb.bg).toBe("#171226");
    expect(fb.fg).toBe("#f6f1ff");
    expect(fb.accent).toBe("#ffc36b");
    expect(sanitizePalette(null).bg).toBe("#171226");
  });

  it("limpa emoji e caracteres sem glifo", () => {
    expect(cleanTxt("Promoção 🔥 imperdível ✨")).toBe("Promoção imperdível");
    expect(cleanTxt("  a   b  ")).toBe("a b");
    expect(cleanTxt(undefined)).toBe("");
    expect(cleanTxt("x".repeat(300), 10)).toBe("xxxxxxxxxx");
  });

  it("escolhe o layout por posição e foto", () => {
    expect(pickLayout(0, 1, true)).toBe("hero");
    expect(pickLayout(0, 1, false)).toBe("minimal");
    expect(pickLayout(3, 4, true)).toBe("cta");
    expect(pickLayout(1, 4, true)).toBe("split");
  });

  it("elRect: padrão do layout + override do usuário, com clamp", () => {
    const r = elRect("hero", "title");
    expect(r).toMatchObject({ x: 6, y: 71, w: 88 });
    const ov = elRect("hero", "title", { title: { x: 20, size: 40 } });
    expect(ov).toMatchObject({ x: 20, y: 71, size: 40 });
    expect(elRect("hero", "title", { title: { hide: true } })).toBeNull();
    expect(elRect("hero", "title", { title: { x: 999 } })!.x).toBe(110);
  });

  it("buildSpec: foto do hero, rotação no carrossel, sem foto → minimal", () => {
    const slides = [
      { title: "Um" }, { title: "Dois" }, { title: "Três" },
    ];
    const spec = buildSpec(slides, { bg: "#171226", fg: "#fff", accent: "#ffc36b" }, ["https://a/1.png", "https://a/2.png"], "carousel");
    expect(spec.slides).toHaveLength(3);
    expect(spec.slides[0].layout).toBe("hero");
    expect(spec.slides[0].photo).toBe("https://a/1.png");
    expect(spec.slides[1].photo).toBe("https://a/2.png");
    expect(spec.slides[2].layout).toBe("cta");
    const noPhoto = buildSpec([{ title: "Solo" }], spec.palette, [], "feed");
    expect(noPhoto.slides[0].layout).toBe("minimal");
    expect(noPhoto.slides[0].photo).toBeNull();
  });

  it("sanitizeSpec: aceita spec válido, rejeita lixo", () => {
    const ok = sanitizeSpec({
      palette: { bg: "#111111", fg: "#eeeeee", accent: "#ff00ff" },
      slides: [{ layout: "hero", title: "Oi", els: { title: { x: 10, size: 50 }, bad: { x: 1 } } }],
    });
    expect(ok?.slides[0].layout).toBe("hero");
    expect(ok?.slides[0].els?.title?.size).toBe(50);
    expect((ok?.slides[0].els as Record<string, unknown>)?.bad).toBeUndefined();
    expect(sanitizeSpec({ slides: [] })).toBeNull();
    expect(sanitizeSpec("x")).toBeNull();
    expect(sanitizeSpec({ slides: [{ layout: "hero" }] })).toBeNull();
  });

  // O pipeline satori→PNG que a /api/posts usa — prova que o render
  // funciona no runtime node (mesmo caminho do opengraph-image).
  it("next/og renderiza PNG em route handler", async () => {
    const el = createElement("div", {
      style: {
        width: "100%", height: "100%", display: "flex",
        alignItems: "center", justifyContent: "center",
        background: "#171226", color: "#f6f1ff",
        fontSize: 60, fontFamily: "sans-serif",
      },
    }, "Promoção da semana");
    const res = new ImageResponse(el, { width: 1080, height: 1080 });
    const buf = Buffer.from(await res.arrayBuffer());
    // Assinatura PNG.
    expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(buf.byteLength).toBeGreaterThan(5_000);
  }, 30_000);
});
