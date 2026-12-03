// Pesquisa de referências externas de design (§7) — busca peças
// publicitárias/editoriais reais na web (Serper Images) e extrai
// atributos composicionais com um modelo de visão. O digest alimenta
// o diretor de arte; as fontes ficam registradas no meta do job.
// Custo controlado: 1 busca + até 2 descrições visuais por geração.
// Falha silenciosa: pesquisa indisponível nunca derruba a geração.
import { getSecret, parseJson, postJson, visionDescribe } from "./ai";

const s = (v: unknown, max = 400) => typeof v === "string" ? v.slice(0, max) : "";

export interface DesignRefHit {
  url: string;
  title: string;
  source: string; // domínio de origem
}

export interface DesignResearch {
  digest: string;            // bloco injetado no prompt do diretor de arte
  refs: DesignRefHit[];      // rastreabilidade (meta do job)
  modelo?: string | null;
}

/** Chave Serper com rotação simples (mesma convenção do pool de reviews). */
async function serperKey(): Promise<string | null> {
  const names = ["SERPER_API_KEY", ...Array.from({ length: 7 }, (_, i) => `SERPER_API_KEY_${i + 1}`)];
  for (const n of names) {
    const k = await getSecret(n);
    if (k) return k;
  }
  return null;
}

/** Busca referências de design e retorna um digest de atributos
 *  extraídos por visão (estrutura, hierarquia, relação texto/imagem,
 *  espaço negativo, tratamento fotográfico). A pesquisa NÃO se limita
 *  ao nicho: a query combina o objetivo com vocabulário de design
 *  publicitário para trazer repertório de fora do segmento. */
export async function researchDesignRefs(input: {
  query: string;        // ex.: "anúncio de restaurante brunch editorial"
  maxHits?: number;     // imagens descritas por visão (default 2, máx 3)
  timeoutMs?: number;
}): Promise<DesignResearch | null> {
  const key = await serperKey();
  if (!key) return null;
  const timeoutMs = input.timeoutMs ?? 12_000;

  const res = await postJson("https://google.serper.dev/images", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      q: `campaign poster editorial typography art direction ${s(input.query, 90)}`,
      num: 8,
      gl: "br",
      hl: "pt-br",
    }),
  }, timeoutMs, 0);
  const imgs = Array.isArray(res?.images) ? res.images as Record<string, unknown>[] : [];
  const hits: DesignRefHit[] = imgs
    .map((r) => ({
      url: s(r.imageUrl, 400),
      title: s(r.title, 120),
      source: s(r.domain ?? r.source, 80),
    }))
    .filter((r) => /^https?:\/\//.test(r.url));
  if (!hits.length) return null;

  // Até `maxHits` referências são EFETIVAMENTE visualizadas por um
  // modelo multimodal — o digest carrega atributos composicionais,
  // não a imagem (nunca copiar marcas/textos de terceiros).
  const maxHits = Math.max(1, Math.min(3, input.maxHits ?? 2));
  const pick = hits.slice(0, maxHits);
  const desc = await visionDescribe(
    [
      "Você é um diretor de arte analisando referências de design publicitário profissional.",
      'Descarte fotos isoladas, mockups sem arte legível e resultados irrelevantes. Responda JSON {"pecas":[{"imagem":1,"tecnica":"decisão visual observada e função"}]}; use o índice da imagem (1-based), ou lista vazia.',
      "estrutura de composição (grid/assimetria/centralização), relação texto-imagem,",
      "hierarquia visual e escala, uso de espaço negativo, tratamento fotográfico,",
      "recursos gráficos (máscaras, recortes, sobreposições, linhas), direção tipográfica.",
      "Relacione acabamento, contraste e profundidade à ordem de leitura. NÃO reproduza marcas, logotipos ou textos —",
      "apenas linguagem visual.",
    ].join("\n"),
    pick.map((h) => h.url),
    700,
  ).catch(() => null);

  const result = parseJson<{ pecas?: { imagem?: number; tecnica?: string }[] }>(desc?.content);
  const refs: DesignRefHit[] = [];
  const techniques: string[] = [];
  for (const item of Array.isArray(result?.pecas) ? result.pecas : []) {
    const hit = pick[(item?.imagem ?? 0) - 1];
    const technique = s(item?.tecnica, 500).trim();
    if (!hit || !technique || refs.includes(hit)) continue;
    refs.push(hit);
    techniques.push(`${hit.source}: ${technique}`);
  }
  if (!refs.length) return null;
  return { digest: ["Repertório externo: adapte a técnica, não copie layout, marcas ou textos.", ...techniques].join("\n"), refs, modelo: desc?.modelo };
}
