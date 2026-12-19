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
  /** Foto vertical (~940×1670): só em topo dividido/arco/bloco, nunca tela cheia. */
  hero: string;
  /** Foto de ambiente (768×512): imagem de apoio da seção "sobre". */
  ambiente: string;
  /** Recortes que flutuam no topo (2 primeiros) e no cardápio (3º em diante). */
  floats: string[];
  /** Fachada 3D em miniatura — ilustração, não a fachada real. */
  fachada: string;
}

const kit = (nicho: string, floats: string[]): AcervoKit => ({
  nicho,
  hero: `${BASE}/${nicho}/hero.webp`,
  ambiente: `${BASE}/${nicho}/ambiente.webp`,
  floats: floats.map((f) => `${BASE}/${nicho}/${f}.webp`),
  fachada: `${BASE}/${nicho}/fachada.webp`,
});

export const ACERVO: Record<string, AcervoKit> = {
  barbearias: kit("barbearias", ["navalha", "maquina", "conjunto", "poste"]),
  hamburguerias: kit("hamburguerias", ["alface", "tomate", "explodido", "batata", "queijo", "picles", "cebola", "carne", "milkshake"]),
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
