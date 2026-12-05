// Creative Reference Library — biblioteca interna de referências
// profissionais de design (repertório visual do SeekerAI). A seleção é
// DETERMINÍSTICA e local: metadados persistidos + ranking por
// características de design — nenhuma chamada paga por geração.
//
// Categorias de referência (§6):
//   A. manual do usuário  → protagonista do conteúdo (refs.ts)
//   B. fotos reais do negócio → assunto real (Instagram/site)
//   C. identidade visual → logo, tipografia, paleta
//   D. referência artística (ESTA biblioteca) → orienta COMO
//      representar; nunca define O QUE aparece.
//
// Regras duras:
//  - só entram no payload refs POSITIVAS + APROVADAS;
//  - NEGATIVAS aprovadas viram apenas bloco "evite" (nunca imagem);
//  - refs de design NUNCA deslocam referências reais do cliente —
//    ocupam só a capacidade remanescente do modelo;
//  - `social_reflib = "0"` desliga a capacidade por completo.

const s = (v: unknown, max = 300) => typeof v === "string" ? v.slice(0, max) : "";
const arr = (v: unknown): string[] => Array.isArray(v) ? (v as unknown[]).map((x) => s(x, 80)).filter(Boolean) : [];

export interface DesignRef {
  id: string;
  nome: string;
  arquivo: string;             // URL pública (site-assets/design-lib/)
  polaridade: "positiva" | "negativa";
  status: "pendente" | "aprovada" | "inativa";
  nichos: string[];
  linguagem: string[];
  personalidade: string[];
  tipo_conteudo: string[];
  formato: string[];
  composicao: string;
  densidade_texto: string;
  tipografia: string;
  fotografia: string;
  elementos: string[];
  intensidade_grafica: string;
  cromatica: string;
  humanizacao: string;
  cta: string;
  pontos_fortes: string[];
  principios: string[];
  evitar: string[];
  uso_count: number;
  ultimo_uso: string | null;
  nota_interna?: string;
}

export interface DesignRefPick {
  ref: DesignRef;
  papel: "principal" | "complementar";
  motivo: string;
  score: number;
}

export interface DesignSelection {
  picks: DesignRefPick[];
  urls: string[];              // imagens na ordem do payload
  audit: { id: string; nome: string; papel: string; motivo: string; score: number }[];
  digest: string;              // bloco para o diretor de arte
  evitarDigest: string;        // anti-exemplos aprovados (texto)
}

type Admin = Pick<import("@supabase/supabase-js").SupabaseClient, "from">;

const ROW = "id,nome,arquivo,polaridade,status,nichos,linguagem,personalidade,tipo_conteudo,formato,composicao,densidade_texto,tipografia,fotografia,elementos,intensidade_grafica,cromatica,humanizacao,cta,pontos_fortes,principios,evitar,uso_count,ultimo_uso,nota_interna" as const;

function toRef(r: Record<string, unknown>): DesignRef {
  return {
    id: s(r.id, 60), nome: s(r.nome, 160), arquivo: s(r.arquivo, 500),
    polaridade: s(r.polaridade, 20) === "negativa" ? "negativa" : "positiva",
    status: (["pendente", "aprovada", "inativa"] as const).includes(r.status as never)
      ? r.status as DesignRef["status"] : "pendente",
    nichos: arr(r.nichos).map((x) => x.toLowerCase()),
    linguagem: arr(r.linguagem).map((x) => x.toLowerCase()),
    personalidade: arr(r.personalidade).map((x) => x.toLowerCase()),
    tipo_conteudo: arr(r.tipo_conteudo).map((x) => x.toLowerCase()),
    formato: arr(r.formato).map((x) => x.toLowerCase()),
    composicao: s(r.composicao, 400), densidade_texto: s(r.densidade_texto, 20) || "baixa",
    tipografia: s(r.tipografia, 400), fotografia: s(r.fotografia, 400),
    elementos: arr(r.elementos), intensidade_grafica: s(r.intensidade_grafica, 20) || "baixa",
    cromatica: s(r.cromatica, 400), humanizacao: s(r.humanizacao, 20) || "ausente",
    cta: s(r.cta, 20) || "ausente",
    pontos_fortes: arr(r.pontos_fortes), principios: arr(r.principios), evitar: arr(r.evitar),
    uso_count: typeof r.uso_count === "number" ? r.uso_count : 0,
    ultimo_uso: typeof r.ultimo_uso === "string" ? r.ultimo_uso : null,
    nota_interna: s(r.nota_interna, 400),
  };
}

/** Carrega a biblioteca: positivas + negativas APROVADAS (uma query). */
export async function loadDesignLibrary(admin: Admin): Promise<{ positivas: DesignRef[]; negativas: DesignRef[] }> {
  const { data } = await admin.from("social_design_refs")
    .select(ROW).eq("status", "aprovada");
  const refs = (data ?? []).map(toRef).filter((r: DesignRef) => r.arquivo);
  return {
    positivas: refs.filter((r: DesignRef) => r.polaridade === "positiva"),
    negativas: refs.filter((r: DesignRef) => r.polaridade === "negativa"),
  };
}

// ── Seleção ─────────────────────────────────────────────────

export interface SelectContext {
  nicho?: string;              // diagnóstico/categoria
  objetivo?: string;           // objetivo comercial da peça
  personalidade?: string;      // posicionamento/linguagem da marca
  formato?: string;            // feed | story | wide
  humanizacao?: string;        // auto | priorizar | nunca
  textoLen?: number;           // caracteres de copy planejada
  recentIds?: Set<string>;     // refs usadas recentemente NESTA marca
  max?: number;                // teto de seleção (default 2, cap 3)
}

/** Tipo de conteúdo inferido do objetivo — vocabulário de social media,
 *  não de nicho. Um post de "oferta" de uma psicóloga pode usar a
 *  linguagem de uma ref de moda. */
export function tipoConteudoAlvo(objetivo: string): string[] {
  const o = objetivo.toLowerCase();
  const out = new Set<string>();
  if (/oferta|promo|desconto|venda|preço|cardápio|agend|compre|reserve/.test(o)) out.add("comercial");
  if (/dica|aprenda|saiba|como |educa|tutorial|curiosidade|mito/.test(o)) out.add("educativo");
  if (/história|bastidor|equipe|sobre nós|institucional|marca|valores|anivers/.test(o)) out.add("institucional");
  if (/frase|reflex|inspir|motivac|bom dia|relacionamento|engaj/.test(o)) out.add("relacionamento");
  if (/data|comemor|natal|páscoa|feriado|dia d/.test(o)) out.add("comemorativo");
  if (/lançamento|novidade|novo |apresent/.test(o)) out.add("lancamento");
  if (!out.size) out.add("institucional");
  out.add("comercial"); // objetivo comercial sempre presente de fundo
  return [...out];
}

const overlap = (a: string[], b: string[]) => {
  if (!a.length || !b.length) return 0;
  const set = new Set(b);
  return a.filter((x) => set.has(x) || [...set].some((y) => x.includes(y) || y.includes(x))).length;
};

/** Ranking determinístico: características de design > nicho.
 *  Anti-repetição: refs usadas recentemente pela mesma marca perdem
 *  força; uso global também penaliza levemente (§15). */
export function scoreDesignRef(r: DesignRef, ctx: SelectContext): { score: number; motivo: string[] } {
  const motivo: string[] = [];
  let score = 0;
  const nicho = (ctx.nicho ?? "").toLowerCase();
  // Nicho pesa menos que características de design — a mesma ref não
  // deve dominar toda seleção de uma marca (transferência cross-nicho).
  if (nicho && r.nichos.some((n) => nicho.includes(n) || n.includes(nicho))) { score += 2; motivo.push(`nicho "${nicho}"`); }
  const tipos = tipoConteudoAlvo(ctx.objetivo ?? "");
  const tm = overlap(r.tipo_conteudo, tipos);
  if (tm) { score += 3 * Math.min(2, tm); motivo.push("tipo de conteúdo"); }
  const pers = (ctx.personalidade ?? "").toLowerCase();
  if (pers && (overlap(r.personalidade, [pers]) || overlap(r.linguagem, [pers]))) { score += 3; motivo.push("personalidade"); }
  if (ctx.formato && (r.formato.includes(ctx.formato) || !r.formato.length)) { score += 1; }
  if (ctx.formato && !r.formato.includes(ctx.formato) && r.formato.length) { score -= 2; }
  const hum = ctx.humanizacao ?? "auto";
  if (hum === "priorizar" && r.humanizacao !== "ausente") { score += 2; motivo.push("humanização"); }
  if (hum === "nunca" && r.humanizacao !== "ausente") { score -= 3; }
  const len = ctx.textoLen ?? 0;
  if (len > 0) {
    const alvo = len < 60 ? "baixa" : len < 200 ? "media" : "alta";
    if (r.densidade_texto === alvo || (alvo === "media" && r.densidade_texto !== "nenhuma")) { score += 2; motivo.push(`densidade ${alvo}`); }
    else if (alvo === "baixa" && r.densidade_texto === "alta") { score -= 2; }
  }
  // Anti-repetição por marca (forte) + global (leve).
  if (ctx.recentIds?.has(r.id)) { score -= 4; motivo.push("usada recentemente nesta marca"); }
  score -= Math.min(3, Math.floor(r.uso_count / 3));
  return { score, motivo };
}

/** IDs de refs de design usadas nos posts recentes DESTA marca —
 *  diversidade por cliente, não global. */
export async function recentDesignRefIds(admin: Admin, workspaceId: string): Promise<Set<string>> {
  const { data } = await admin.from("social_posts")
    .select("meta").eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false }).limit(10);
  const ids = new Set<string>();
  for (const p of data ?? []) {
    const rd = (p.meta as Record<string, unknown> | null)?.refs_design;
    for (const e of Array.isArray(rd) ? rd as Record<string, unknown>[] : []) {
      const id = s(e.id, 60); if (id) ids.add(id);
    }
  }
  return ids;
}

/** Seleciona 1 principal + até 1 complementar (3ª só se pedida e com
 *  score compatível). Complementar precisa agregar um eixo diferente —
 *  evita duas referências redundantes (§9). */
export function selectDesignRefs(refs: DesignRef[], ctx: SelectContext): DesignRefPick[] {
  const max = Math.max(1, Math.min(3, ctx.max ?? 2));
  if (!refs.length) return [];
  const ranked = refs
    .map((ref) => ({ ref, ...scoreDesignRef(ref, ctx) }))
    .sort((a, b) => b.score - a.score || a.ref.uso_count - b.ref.uso_count || a.ref.id.localeCompare(b.ref.id));
  const top = ranked[0];
  if (!top || top.score <= 0) return [];
  // Rotação: entre os candidatos empatados no topo (score ≥ top − 1),
  // vence o menos usado — a principal varia entre gerações em vez de
  // fixar sempre a mesma referência da marca.
  const topPick = ranked
    .filter((c) => c.score >= top.score - 1)
    .sort((a, b) => a.ref.uso_count - b.ref.uso_count || a.ref.id.localeCompare(b.ref.id))[0];
  const picks: DesignRefPick[] = [{
    ref: topPick.ref, papel: "principal",
    motivo: topPick.motivo.join(", ") || "maior aderência geral", score: topPick.score,
  }];
  if (max < 2) return picks;
  for (const c of ranked.filter((x) => x.ref.id !== topPick.ref.id)) {
    if (picks.length >= max) break;
    if (c.score < Math.max(2, topPick.score * 0.5)) break;
    // Eixo complementar: traz força onde a principal é mais fraca —
    // tipografia/fotografia/elementos distintos, senão pula.
    const dif = c.ref.tipografia !== topPick.ref.tipografia
      || c.ref.fotografia !== topPick.ref.fotografia
      || overlap(c.ref.elementos, topPick.ref.elementos) < c.ref.elementos.length;
    if (!dif) continue;
    picks.push({
      ref: c.ref, papel: picks.length === 1 ? "complementar" : "complementar",
      motivo: c.motivo.join(", ") || "eixo complementar", score: c.score,
    });
  }
  return picks;
}

/** Bloco de direção para o AD (§10): diz O QUE aproveitar e O QUE não
 *  reproduzir de cada ref — a interpretação alimenta o Creative Brief. */
export function designRefsDigest(sel: DesignSelection | { picks: DesignRefPick[]; evitarDigest: string }): string {
  const linhas = [
    "BIBLIOTECA DE DESIGN — referências artísticas selecionadas pelo PADRÃO DE",
    "ACABAMENTO, não pelo layout. Elas orientam COMO representar (qualidade de",
    "execução, hierarquia, tipografia, tratamento) — nunca O QUE representar:",
    "não importe pessoas, produtos, marcas, textos nem layouts exatos.",
    "REGRA DURA: é PROIBIDO reproduzir o dispositivo gráfico literal da",
    "referência (banda/bloco de cor, arco, pill, card, moldura, faixa). A",
    "anatomia descrita é contexto para você entender POR QUE ela funciona —",
    "você deve compor uma estrutura NOVA para este cliente a partir dos",
    "princípios, não recriar a estrutura da referência.",
  ];
  for (const p of sel.picks) {
    const r = p.ref;
    linhas.push(
      `${p.papel === "principal" ? "PRINCIPAL" : "COMPLEMENTAR"} "${s(r.nome, 80)}"` +
      ` (${p.papel === "principal" ? "padrão de composição/estrutura" : "padrão de tipografia/acabamento"}):`,
      `  aproveitar (diretiva): ${r.principios.slice(0, 4).join("; ") || r.pontos_fortes.slice(0, 4).join("; ") || "—"}.`,
      `  tipografia: ${s(r.tipografia, 200) || "—"}; fotografia: ${s(r.fotografia, 200) || "—"};` +
      ` cor: ${s(r.cromatica, 200) || "—"}.`,
      `  anatomia (contexto — NÃO copiar): ${s(r.composicao, 200) || "—"};` +
      ` elementos: ${r.elementos.join(", ") || "nenhum"}.`,
      `  NÃO reproduzir: ${[...r.evitar.slice(0, 3), "a estrutura/dispositivo gráfico literal"].join("; ")}.`,
    );
  }
  const selFull = sel as DesignSelection;
  if (selFull.evitarDigest) linhas.push(`ANTI-EXEMPLOS (evite conscientemente): ${selFull.evitarDigest}`);
  linhas.push("Interprete os princípios na identidade DESTE cliente — adapte, não copie.");
  return linhas.join("\n");
}

/** Digest dos anti-exemplos aprovados (referências negativas viram
 *  apenas texto de "o que evitar" — jamais imagem no payload). */
export function negativosDigest(refs: DesignRef[]): string {
  const items = refs
    .flatMap((r) => [...r.evitar, ...r.pontos_fortes.map((f) => `como "${s(r.nome, 50)}": ${f}`)])
    .filter(Boolean).slice(0, 6);
  return items.join("; ");
}

/** Seleção completa: positivas ranqueadas + anti-exemplos + digest. */
export function buildDesignSelection(
  lib: { positivas: DesignRef[]; negativas: DesignRef[] },
  ctx: SelectContext,
): DesignSelection | null {
  const picks = selectDesignRefs(lib.positivas, ctx);
  const ev = negativosDigest(lib.negativas);
  if (!picks.length) {
    return ev ? { picks: [], urls: [], audit: [], digest: "", evitarDigest: ev } : null;
  }
  const sel: DesignSelection = {
    picks,
    urls: picks.map((p) => p.ref.arquivo),
    audit: picks.map((p) => ({ id: p.ref.id, nome: p.ref.nome, papel: p.papel, motivo: p.motivo, score: p.score })),
    digest: "",
    evitarDigest: ev,
  };
  sel.digest = designRefsDigest(sel);
  return sel;
}

/** Incrementa uso (fire-and-forget — auditoria §15, não é hot path).
 *  Recebe as refs selecionadas (o uso_count atual já veio da query). */
export async function recordDesignRefUsage(admin: Admin, refs: DesignRef[]): Promise<void> {
  if (!refs.length) return;
  const now = new Date().toISOString();
  await Promise.all(refs.map((r) =>
    admin.from("social_design_refs")
      .update({ uso_count: r.uso_count + 1, ultimo_uso: now })
      .eq("id", r.id)
      .then(() => {}, () => {})));
}
