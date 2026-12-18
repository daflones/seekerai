import { describe, expect, it } from "vitest";
import { ART_DIRECTIONS, NICHE_DIRECTIONS, contrast, directionPalette, getDirection } from "./art-direction";
// O gen-service escolhe a direção; o renderizador aplica. As duas listas precisam bater.
import * as gen from "../../../../gen-service/src/art-direction";

describe("direções de arte", () => {
  it("gen-service e renderizador têm os mesmos nichos e direções", () => {
    expect(gen.NICHE_DIRECTIONS).toEqual(NICHE_DIRECTIONS);
  });

  it("toda direção citada num nicho existe e tem humor igual nos dois lados", () => {
    for (const ids of Object.values(NICHE_DIRECTIONS)) {
      for (const id of ids) {
        const dir = getDirection(id);
        expect(dir, id).toBeDefined();
        expect(gen.DIRECTION_MOOD[id], id).toBe(dir!.mood);
      }
    }
  });

  it("texto e botão legíveis em toda paleta", () => {
    for (const dir of Object.values(ART_DIRECTIONS)) {
      expect(contrast(dir.cores.text, dir.cores.bg), `${dir.id} texto`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dir.cores.accentInk, dir.cores.accent), `${dir.id} botão`).toBeGreaterThanOrEqual(3);
    }
  });

  it("cor da marca só entra quando aparece no fundo", () => {
    const dir = getDirection("clinica-clara")!;
    expect(directionPalette(dir, { accent: "#ffffff" }).accent).toBe(dir.cores.accent);
    expect(directionPalette(dir, { accent: "#7a1f3d" }).accent).toBe("#7a1f3d");
  });

  it("id desconhecido não quebra o site", () => {
    expect(getDirection("nao-existe")).toBeFalsy();
    expect(getDirection(undefined)).toBeFalsy();
  });
});

describe("escolha de direção no gerador", () => {
  it("é estável para o mesmo estabelecimento e varia entre estabelecimentos", () => {
    const a = gen.chooseDirection({ paleta: "barbearia", slug: "barbearia-costa-uberaba" });
    expect(gen.chooseDirection({ paleta: "barbearia", slug: "barbearia-costa-uberaba" })).toEqual(a);
    const ids = new Set(
      ["a", "b", "c", "d", "e", "f", "g", "h"].map((s) => gen.chooseDirection({ paleta: "barbearia", slug: `barbearia-${s}` }).id),
    );
    expect(ids.size).toBeGreaterThan(1);
  });

  it("regerar troca a direção", () => {
    const a = gen.chooseDirection({ paleta: "cafe", slug: "cafe-x", seed: 0 });
    const b = gen.chooseDirection({ paleta: "cafe", slug: "cafe-x", seed: 1 });
    expect(b.id).not.toBe(a.id);
  });

  it("sempre devolve uma direção do nicho (ou genérica)", () => {
    for (const paleta of [...Object.keys(NICHE_DIRECTIONS), "nicho-novo"]) {
      const { id } = gen.chooseDirection({ paleta, slug: "x" });
      expect(getDirection(id) ?? (id === gen.BARBER_CINEMA ? true : undefined), `${paleta} → ${id}`).toBeDefined();
    }
  });
});
