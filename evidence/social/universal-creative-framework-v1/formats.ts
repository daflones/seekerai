// Fonte ÚNICA de verdade do formato (§1 validação final): o texto de
// canvas vai ao prompt criativo e ao bloco técnico; o ratio vai ao
// snapshot e ao payload do provedor. Todos derivam da mesma chave.
export const ASPECT_TXT: Record<string, string> = {
  feed: "1080×1080 px, proporção 1:1 quadrada",
  portrait: "1080×1350 px, proporção 4:5 vertical",
  story: "1080×1920 px, proporção 9:16 vertical (stories)",
  reels_cover: "1080×1920 px, proporção 9:16 vertical (capa de reels)",
  carousel: "1080×1080 px, proporção 1:1 quadrada",
};

export const ASPECT_RATIO: Record<string, string> = {
  feed: "1:1", portrait: "4:5", story: "9:16", reels_cover: "9:16", carousel: "1:1",
};
