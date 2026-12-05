// Reference Intelligence — planejamento DETERMINÍSTICO das referências
// de imagem: decide o destino de cada imagem (modelo multimodal, camada
// composite protegida ou descarte) e produz o manifesto que acompanha o
// job (rastreabilidade §12/§29). Puro — sem IO, sem chamadas pagas.
//
// Hierarquia absoluta (§5):
//   1) instrução explícita do usuário (direcao/instrucao da ref)
//   2) referências MANUAIS — produto principal é protagonista
//   3) identidade aprovada (logo real / espécime tipográfico)
//   4) referências do Instagram — complemento, nunca substituem manual
//   5) recursos gerados por IA

export interface ManualRefInput {
  urls: string[];          // urls[0] = melhor versão (editada se permitida)
  uso: string;             // descrição para o diretor de arte
  finalidade: string;      // chave de REF_FINALIDADES ("decidir" = IA decide)
  permite_ia: boolean;
  obrigatoria: boolean;
}

export interface IgRefInput {
  url: string;
  cats: string[];
  score: number;
}

export interface DesignRefInput {
  url: string;
  papel: string;           // referencia_design_principal | _complementar
  id: string;              // id na biblioteca (auditoria)
  nome?: string;           // nome na biblioteca (auditoria)
  motivo: string;          // motivo da seleção
}

export interface ManifestEntry {
  idx: number;             // REF# (manual) ou IG# (instagram) — ordem de entrada
  fonte: "manual" | "instagram" | "especime_tipografico" | "design_lib";
  papel: string;           // finalidade declarada/inferida
  obrigatoria: boolean;
  permite_ia: boolean | null;
  destino: "modelo" | "composite" | "descartada";
  motivo: string;          // por que este destino
  provider_idx: number | null; // posição no array enviado ao modelo
  score?: number;          // relevância calculada (IG)
  cats?: string[];         // categorias classificadas (IG)
  ref_id?: string;         // id na biblioteca (design_lib — rastreabilidade §6)
  nome?: string;           // nome na biblioteca (design_lib)
  url?: string;            // URL/caminho persistente da referência (design_lib)
}

export interface RefPlan {
  /** URLs na ordem enviada ao modelo de imagem. */
  aiUrls: string[];
  /** Papel de cada URL em aiUrls (mesmo índice). */
  papeis: string[];
  /** Índices (em `manual`) cujas imagens entram por composite. */
  protectedIdx: number[];
  manifest: ManifestEntry[];
  /** Entradas destrinçadas para refDescs do AD (mesma ordem de entrada). */
  descartadas: ManifestEntry[];
}

const STYLE = new Set(["estetica", "composicao", "identidade", "iluminacao"]);

export function subjectRef(r: ManualRefInput): boolean {
  return r.finalidade !== "logo" && !STYLE.has(r.finalidade);
}

/** Função inferida da referência quando o usuário deixou "decidir":
 *  obrigatória → assunto principal; modificável → referência de
 *  assunto/estilo; protegida sem finalidade → assunto preservado. */
function papelRef(r: ManualRefInput): string {
  if (r.finalidade && r.finalidade !== "decidir") return r.finalidade;
  if (r.obrigatoria) return "assunto_principal";
  return "assunto";
}

/** Planeja o envio das referências ao modelo + composite.
 *  `cap` = capacidade de imagens do provedor para ESTA chamada.
 *  Regras:
 *   - manual protegida (sem permite_ia + finalidade protegida/obrigatória)
 *     → composite (imagem intocada por cima da arte gerada);
 *   - TODA outra manual → modelo (corrige o limbo das "decidir": o
 *     usuário enviou, a imagem precisa chegar ao modelo);
 *   - espécime tipográfico → modelo, depois das manuais;
 *   - IG → modelo só na capacidade restante, por score; o que não couber
 *     é descartado COM motivo (nunca desloca manual — cap é elevado se
 *     necessário para caber TODAS as manuais). */
export function planReferences(input: {
  manual: ManualRefInput[];
  ig?: IgRefInput[];
  typoSpecUrl?: string | null;
  design?: DesignRefInput[];
  cap: number;
  /** UCF (sem etapa de composite): refs manuais protegidas — exceto logo —
   *  vão ao modelo com instrução de PRESERVAÇÃO (permite_ia=false), em
   *  vez de virar camada intacta. Logo protegida sempre exige composite. */
  protegidasAoModelo?: boolean;
}): RefPlan {
  const { manual, ig = [], typoSpecUrl = null, design = [], protegidasAoModelo = false } = input;
  const cap = Math.max(1, input.cap);
  const manifest: ManifestEntry[] = [];
  const protectedIdx: number[] = [];
  const modelManual: { url: string; papel: string; idx: number }[] = [];

  manual.forEach((r, i) => {
    const papel = papelRef(r);
    const protegida = r.finalidade === "logo" || (!r.permite_ia && (r.obrigatoria || subjectRef(r)));
    if (protegida && !(protegidasAoModelo && r.finalidade !== "logo")) {
      protectedIdx.push(i);
      manifest.push({
        idx: i + 1, fonte: "manual", papel, obrigatoria: r.obrigatoria,
        permite_ia: false, destino: "composite", provider_idx: null,
        motivo: r.obrigatoria
          ? "obrigatória e sem modificação autorizada — entra como camada intacta"
          : `finalidade "${r.finalidade}" protegida — entra como camada intacta`,
      });
    } else {
      modelManual.push({ url: r.urls[0], papel, idx: i });
      manifest.push({
        idx: i + 1, fonte: "manual", papel, obrigatoria: r.obrigatoria,
        permite_ia: r.permite_ia, destino: "modelo", provider_idx: null,
        motivo: protegida
          ? "modificação não autorizada — entra ao modelo com instrução de preservação (sem camada composite no UCF)"
          : r.permite_ia
            ? "modificação autorizada — referência visual direta ao modelo"
            : r.finalidade === "decidir"
              ? "função delegada à IA — entra ao modelo como referência de assunto/estilo"
              : `finalidade "${r.finalidade}" é estética/inspiracional — referência ao modelo`,
      });
    }
  });

  modelManual.sort((a, b) => Number(subjectRef(manual[b.idx])) - Number(subjectRef(manual[a.idx])));
  // Espécime tipográfico — referência de identidade aprovada.
  const spec = typoSpecUrl
    ? { url: typoSpecUrl, papel: "especime_tipografico" } : null;

  // IG — complemento de ambiente/produto/contexto; nunca desloca nem
  // substitui a referência manual (§14A UCF: antes `hasSubject` zerava o
  // IG — comportamento errado: manual protagonista ≠ IG proibido).
  // §14B UCF: orçamento total = cap. Reservam-se vagas p/ refs
  // profissionais SELECIONADAS antes do IG preencher — sem estourar o
  // limite; se referências obrigatórias esgotarem o cap, a limitação é
  // registrada no manifesto, não silenciada.
  const designReserva = Math.min(2, design.filter((d) => d.url).length);
  const capacidadeIg = Math.max(0, cap - modelManual.length - (spec ? 1 : 0) - designReserva);
  const igSel = ig.filter((g) => g.url).slice(0, capacidadeIg);
  const igOut = ig.filter((g) => g.url).slice(capacidadeIg);
  const capacidadeDesign = Math.max(0, cap - modelManual.length - (spec ? 1 : 0) - igSel.length);
  const designSel = design.filter((d) => d.url).slice(0, capacidadeDesign);
  const designOut = design.filter((d) => d.url).slice(designSel.length);

  const aiUrls = [
    ...modelManual.map((m) => m.url),
    ...(spec ? [spec.url] : []),
    ...igSel.map((g) => g.url),
    ...designSel.map((d) => d.url),
  ];
  const papeis = [
    ...modelManual.map((m) => m.papel),
    ...(spec ? [spec.papel] : []),
    ...igSel.map(() => "referencia_instagram"),
    ...designSel.map((d) => d.papel),
  ];

  // provider_idx nas entradas do manifesto.
  let mi = modelManual.length;
  modelManual.forEach((m, i) => { manifest[m.idx].provider_idx = i; });
  if (spec) {
    manifest.push({
      idx: 0, fonte: "especime_tipografico", papel: "especime_tipografico",
      obrigatoria: false, permite_ia: null, destino: "modelo",
      provider_idx: mi++, motivo: "amostra da identidade tipográfica aprovada",
    });
  }
  igSel.forEach((g, i) => {
    manifest.push({
      idx: i + 1, fonte: "instagram", papel: "referencia_instagram",
      obrigatoria: false, permite_ia: null, destino: "modelo",
      provider_idx: mi++, motivo: `relevante para o objetivo (score ${g.score.toFixed(1)})`,
      score: g.score, cats: g.cats,
    });
  });
  designSel.forEach((d, i) => {
    manifest.push({
      idx: i + 1, fonte: "design_lib", papel: d.papel,
      obrigatoria: false, permite_ia: null, destino: "modelo",
      provider_idx: mi++, motivo: `biblioteca de design: ${(d.motivo || "selecionada").slice(0, 140)}`,
      ref_id: d.id, nome: d.nome, url: d.url?.slice(0, 300),
    });
  });
  designOut.forEach((d, i) => {
    manifest.push({
      idx: designSel.length + i + 1, fonte: "design_lib", papel: d.papel,
      obrigatoria: false, permite_ia: null, destino: "descartada",
      provider_idx: null,
      motivo: "capacidade esgotada por referências reais do cliente (prioridade) — limitação registrada",
      ref_id: d.id, nome: d.nome, url: d.url?.slice(0, 300),
    });
  });
  const descartadas = igOut.map((g, i) => ({
    idx: igSel.length + i + 1, fonte: "instagram" as const,
    papel: "referencia_instagram", obrigatoria: false, permite_ia: null,
    destino: "descartada" as const, provider_idx: null,
    motivo: "capacidade do modelo esgotada por referências de maior prioridade",
    score: g.score, cats: g.cats,
  }));
  manifest.push(...descartadas);

  return { aiUrls, papeis, protectedIdx, manifest, descartadas };
}

/** O que DEVE ser preservado por classe de assunto (§3) — a transformação
 *  profissionaliza a referência, nunca a substitui. */
const PRESERVA_POR_PAPEL: Record<string, string> = {
  produto: "identidade, formato, proporções, cores reais, materiais, embalagem, rótulos e detalhes distintivos",
  pessoa: "identidade facial, tom de pele, cabelo e características reconhecíveis — não a transforme em outra pessoa",
  estabelecimento: "arquitetura, fachada, mobiliário e elementos distintivos reais do espaço",
  logo: "o arquivo exato — nunca redesenhe nem estilize",
  assunto_principal: "identidade e características essenciais que tornam o assunto reconhecível",
  assunto: "identidade e características essenciais que tornam o assunto reconhecível",
};

/** Bloco textual para o prompt FINAL do modelo de imagem — identifica
 *  a função de cada imagem de entrada na ordem em que foi enviada,
 *  incluindo a permissão de transformação (§9): refs com modificação
 *  autorizada devem ser PROFISSIONALIZADAS (iluminação, enquadramento,
 *  ambientação, lifestyle), preservando a identidade do assunto. */
export function refRolesPrompt(
  entries: { papel: string; fonte?: string; permite_ia?: boolean | null }[],
): string {
  if (!entries.length) return "";
  const linhas = entries.map((e, i) => {
    const role = e.fonte === "design_lib" || e.papel.startsWith("referencia_design")
      ? `referência ARTÍSTICA de design (${e.papel.replace("referencia_design_", "")}): ` +
        `marca apenas o PADRÃO DE ACABAMENTO (qualidade de execução, hierarquia, ` +
        `tipografia, tratamento fotográfico). NÃO copie a estrutura, o layout nem ` +
        `o dispositivo gráfico dela (banda/bloco de cor, arco, pill, card, moldura); ` +
        `NÃO importe assunto, pessoas, produtos, marcas nem textos. Componha uma ` +
        `estrutura nova, com acabamento equivalente`
      : e.fonte === "especime_tipografico" || e.papel === "especime_tipografico"
      ? "espécime da tipografia da marca — aparência das letras; NÃO copie textos nem layout dele"
      : e.fonte === "instagram" || e.papel === "referencia_instagram"
        ? "foto real do estabelecimento (Instagram) — referência de ambiente/produtos/identidade; inspire-se, não copie literalmente, NUNCA substitui referência manual"
        : STYLE.has(e.papel)
          ? `referência MANUAL de estilo (${e.papel}): extraia somente esta técnica; não importe assunto, marca ou texto`
        : e.permite_ia
          ? `referência MANUAL do usuário (${e.papel}) com TRANSFORMAÇÃO AUTORIZADA — ` +
            `aja como fotógrafo publicitário: reconstrua iluminação, melhore enquadramento ` +
            `e qualidade, crie ambientação de estúdio ou cena de lifestyle/humanizada se ` +
            `servir ao conceito. Preserve: ${PRESERVA_POR_PAPEL[e.papel] ?? PRESERVA_POR_PAPEL.assunto}. ` +
            `O resultado é uma EVOLUÇÃO da referência, não sua substituição`
          : `referência MANUAL do usuário (${e.papel}) — trate como protagonista do assunto; ` +
            `preserve: ${PRESERVA_POR_PAPEL[e.papel] ?? PRESERVA_POR_PAPEL.assunto}`;
    return `IMAGEM ${i + 1}: ${role}`;
  });
  return [
    "REFERÊNCIAS DE IMAGEM anexadas (na ordem enviada):",
    ...linhas,
    "Siga a função indicada para cada imagem; estilo e ambiente não definem o protagonista.",
  ].join("\n");
}

/** Diretriz de humanização (§18-22): "auto" deixa o AD decidir,
 *  "priorizar" pede cena humanizada, "nunca" proíbe NOVAS pessoas
 *  (pessoas já presentes em refs protegidas permanecem). */
export type Humanizacao = "auto" | "priorizar" | "nunca";

export function humanizacaoInstr(h: Humanizacao | undefined): string {
  if (h === "priorizar") {
    return "HUMANIZAÇÃO: o usuário pediu cena HUMANIZADA — use pessoas reais em " +
      "interação natural com o produto/serviço/ambiente (mãos, gestos, uso, " +
      "consumo, atendimento). Fotografia espontânea, não pose de catálogo.";
  }
  if (h === "nunca") {
    return "HUMANIZAÇÃO: NÃO adicione pessoas novas à cena (mãos, silhuetas e " +
      "figuras também contam). Pessoas já presentes em fotos protegidas " +
      "permanecem — a restrição é só sobre gente CRIADA pela IA.";
  }
  return "";
}
