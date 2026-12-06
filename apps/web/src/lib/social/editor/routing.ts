// Roteamento obrigatório por natureza do elemento (§3, V1.2).
// Puro e testável — decide O QUE fazer com cada elemento detectado:
//   texto   → reconstrução tipográfica nativa (NUNCA recorte)
//   forma   → camada shape nativa (filetes, linhas, ornamentos)
//   logo    → asset oficial aprovado quando viável
//   efeito  → propriedade do elemento correspondente, não camada
//   foto/pessoa/produto/imagem/fundo → edição generativa existente
// Um texto nunca cai em recorte retangular por ausência de
// propriedade tipográfica — a reconstrução usa o que houver e
// registra a incerteza; sem conteúdo textual, oferece-se a IA.
export type ExtractRoute =
  | { kind: "text" }
  | { kind: "shape"; shape: "rect" | "pill" | "circle" | "line" }
  | { kind: "logo_asset" }
  | { kind: "generative"; motivo: string }
  | { kind: "refuse"; motivo: string };

/** Forma mínima — aceita tanto ArtElement (server) quanto o
 * EditorElement solto do cliente (tipo: string). */
export interface RouteInput {
  tipo: string;
  editabilidade?: string;
  texto?: string;
  papel?: string;
  bbox: { x: number; y: number; w: number; h: number };
}

const PHOTO = "elemento fotográfico — a edição com IA altera esse conteúdo direto na imagem";

export function extractionRoute(el: RouteInput): ExtractRoute {
  switch (el.tipo) {
    case "texto":
      return el.texto?.trim()
        ? { kind: "text" }
        : { kind: "generative", motivo: "texto sem conteúdo detectado — use a edição com IA" };
    case "forma": {
      const { w, h } = el.bbox;
      const papel = (el.papel ?? "").toLowerCase();
      const shape = (w <= 3 || h <= 3) ? "line"
        : /selo|cta|bot|badge|pill/.test(papel) ? "pill"
        : Math.abs(w - h) <= 3 && w <= 30 ? "circle"
        : "rect";
      return { kind: "shape", shape };
    }
    case "logo":
      return { kind: "logo_asset" };
    case "efeito":
      return { kind: "refuse", motivo: "efeito é propriedade do elemento correspondente — não vira camada separada" };
    case "fundo":
      return { kind: "generative", motivo: "o fundo é a base da peça — use a edição com IA" };
    default: // imagem | pessoa | produto | desconhecido
      return { kind: "generative", motivo: PHOTO };
  }
}

/** Ids dos elementos textuais com conteúdo — alvo do botão
 * "Transformar textos em camadas" (§8). */
export function batchTextIds(elementos: { id: string; tipo: string; texto?: string }[]): string[] {
  return elementos.filter((e) => e.tipo === "texto" && e.texto?.trim()).map((e) => e.id);
}

/** Tipos exibidos como overlay na composição — elementos gráficos
 * relevantes, não objetos fotográficos (§12). */
export const OVERLAY_TYPES = new Set(["texto", "forma", "logo", "efeito"]);
