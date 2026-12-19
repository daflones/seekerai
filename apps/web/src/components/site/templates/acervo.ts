/* Acervo visual por nicho (Biblioteca Visual SeekerAI).

   Imagens conceituais geradas para o nicho — NUNCA apresentadas como
   registro do estabelecimento (equipe, resultado, fachada real). Usos:
   - foto de reserva do topo/sobre quando o negócio não tem foto própria;
   - recortes PNG flutuando como enfeite (aria-hidden);
   - fachada 3D em miniatura como ilustração do bloco de contato.
   A foto real do cliente sempre tem prioridade.

   Arquivos em apps/web/public/acervo/<nicho>/ (WebP). O site-renderer
   (subdomínios) não serve o public/ do app, então a URL é absoluta. */

const BASE = (process.env.NEXT_PUBLIC_ACERVO_BASE ?? "https://seekerai.com.br").replace(/\/$/, "") + "/acervo";

export interface AcervoKit {
  nicho: string;
  /** Foto vertical (~940×1670): só em topo emoldurado, nunca tela cheia. */
  hero: string;
  /** Foto de ambiente (768×512): imagem de apoio da seção "sobre". */
  ambiente: string;
  /** Como o topo sem foto própria se monta:
      - "frame": a foto do acervo numa moldura, com recortes presos aos cantos;
      - "explode": o produto montado camada por camada no centro, que
        explode em vista explodida assim que a página abre; a foto vai pro "sobre". */
  heroMode: "frame" | "explode";
  /** Camadas do produto, de baixo pra cima (modo "explode"). */
  camadas?: Camada[];
  /** Recortes presos aos cantos da moldura do topo, do maior pro menor. */
  orbit: string[];
  /** Recorte de vitrine ao lado do título do cardápio/serviços. */
  vitrine: string;
  /** Fachada 3D em miniatura — ilustração, não a fachada real. */
  fachada: string;
}

/** Camada da vista explodida. w = largura (% do palco); y0 = centro
    montado e y1 = centro explodido (% da altura); r = giro final (graus). */
export interface Camada { src: string; w: number; y0: number; y1: number; r: number }

const u = (nicho: string, f: string) => `${BASE}/${nicho}/${f}.webp`;

export const ACERVO: Record<string, AcervoKit> = {
  barbearias: {
    nicho: "barbearias", hero: u("barbearias", "hero"), ambiente: u("barbearias", "ambiente"),
    heroMode: "frame", orbit: [u("barbearias", "navalha"), u("barbearias", "maquina")],
    vitrine: u("barbearias", "conjunto"), fachada: u("barbearias", "fachada"),
  },
  hamburguerias: {
    nicho: "hamburguerias", hero: u("hamburguerias", "hero"), ambiente: u("hamburguerias", "ambiente"),
    heroMode: "explode", orbit: [],
    camadas: ([
      ["pao-base", 50, 60, 87, 0], ["carne", 51, 57, 73, -3], ["queijo", 47, 54.5, 62.5, 4],
      ["cebola", 38, 53, 53, -6], ["picles", 34, 52, 45.5, 8], ["tomate", 42, 50.5, 34.5, -4],
      ["alface", 53, 49, 25, 3], ["pao-topo", 51, 44, 10, -2],
    ] as const).map(([f, w, y0, y1, r]) => ({ src: u("hamburguerias", f), w, y0, y1, r })),
    vitrine: u("hamburguerias", "batata"), fachada: u("hamburguerias", "fachada"),
  },
};

/** Kit do acervo para o negócio (paleta do site + categoria do lead).
    Hoje só barbearias e hamburguerias (prévia); os outros 44 nichos
    entram depois de aprovado o visual. */
export function acervoFor(paleta: string | null | undefined, categoria?: string | null): AcervoKit | null {
  const c = (categoria ?? "").toLowerCase();
  if (paleta === "barbearia" || /barbearia|barber|barbeiro/.test(c)) return ACERVO.barbearias;
  if (paleta === "trattoria" && /hamb[uú]rgu|burger|lanchonete|smash/.test(c)) return ACERVO.hamburguerias;
  return null;
}

/** Ícones do acervo (pintados na cor da direção via CSS mask). */
export const ACERVO_ICON = (name: string) => `${BASE}/icones/${name}.webp`;
