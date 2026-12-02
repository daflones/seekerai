// Estrutura semântica flexível de textos publicitários — client-safe.
//
// O copywriter decide QUAIS elementos aparecem na arte (o resto fica na
// legenda). Campos legados title/subtitle/body/cta continuam válidos:
// `copyElementos()` deriva elementos deles quando a IA não emite o novo
// formato — e nunca o contrário (fallbacks não inventam textos).

export interface CopyElemento {
  id: string;            // identificador estável (titulo, preco, data…)
  funcao: string;        // gancho|apoio|contexto|chamada|preco|data|selo|assinatura|micro|destaque|servico
  texto: string;         // texto exato em pt-BR
  prioridade: number;    // 1 = principal, 2 = apoio, 3 = micro
  tratamento?: string;   // display|destaque|texto|micro — direção tipográfica
  obrigatorio?: boolean; // tem que aparecer na arte
}

const LEGADO: { campo: string; id: string; funcao: string; pri: number; trat: string }[] = [
  { campo: "title", id: "titulo", funcao: "gancho", pri: 1, trat: "display" },
  { campo: "subtitle", id: "subtitulo", funcao: "apoio", pri: 2, trat: "destaque" },
  { campo: "body", id: "texto", funcao: "contexto", pri: 2, trat: "texto" },
  { campo: "badge", id: "selo", funcao: "selo", pri: 3, trat: "micro" },
  { campo: "cta", id: "cta", funcao: "chamada", pri: 2, trat: "destaque" },
];

const FUNCOES = new Set(["gancho", "apoio", "contexto", "chamada", "preco",
  "data", "selo", "assinatura", "micro", "destaque", "servico", "info"]);
const TRATS = new Set(["display", "destaque", "texto", "micro"]);

const txt = (v: unknown, max = 160): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

/** Normaliza a copy em uma lista ordenada de elementos semânticos.
 *  - copy.elementos (novo schema) prevalece quando válido;
 *  - senão, deriva dos campos legados presentes (sem inventar nada);
 *  - elementos vazios/duplicados de texto são descartados. */
export function copyElementos(copy: Record<string, unknown> | null | undefined): CopyElemento[] {
  if (!copy || typeof copy !== "object") return [];
  const raw = Array.isArray(copy.elementos) ? copy.elementos : null;
  const out: CopyElemento[] = [];
  const seen = new Set<string>();
  const push = (e: CopyElemento) => {
    const k = e.texto.toLowerCase();
    if (!e.texto || seen.has(k)) return;
    seen.add(k);
    out.push(e);
  };
  if (raw) {
    raw.forEach((r, i) => {
      if (!r || typeof r !== "object") return;
      const o = r as Record<string, unknown>;
      const texto = txt(o.texto);
      if (!texto) return;
      const funcao = FUNCOES.has(String(o.funcao)) ? String(o.funcao) : "apoio";
      const pri = [1, 2, 3].includes(Number(o.prioridade)) ? Number(o.prioridade) : 2;
      push({
        id: txt(o.id, 40) || `${funcao}_${i}`,
        funcao, texto, prioridade: pri,
        tratamento: TRATS.has(String(o.tratamento)) ? String(o.tratamento) : undefined,
        obrigatorio: o.obrigatorio === true,
      });
    });
    if (out.length) return out.sort((a, b) => a.prioridade - b.prioridade);
  }
  for (const l of LEGADO) {
    const texto = txt(copy[l.campo]);
    if (texto) push({ id: l.id, funcao: l.funcao, texto, prioridade: l.pri, tratamento: l.trat });
  }
  return out;
}

/** Bloco compacto para prompts: elementos semânticos quando existem,
 *  campos legados caso contrário — o AD recebe a intenção, não template. */
export function elementosPromptBlock(copy: Record<string, unknown>): string {
  const els = copyElementos(copy);
  if (!els.length) return JSON.stringify(copy);
  return JSON.stringify({ elementos: els });
}
