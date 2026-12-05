# CODE EXCERPTS — pipeline de construção (verbatim do commit cf0f48b)

## 1. Chamada do planner no lab (pipeline.ts ~2185-2224)
```ts
    });
  }
  // Intent: UMA chamada de inteligência criativa produz o prompt
  // artístico + legenda — mesmo caminho do runGenArt (engine=intent).
  let intentOut: ReturnType<typeof parseIntentResponse> = null;
  let intentResposta: string | null = null;
  let intentModelo: string | null = null;
  let intentTecnico = "";
  if (modoLab === "intent") {
    const fontesObj = kit && rec(kit.fontes) ? kit.fontes as Record<string, unknown> : null;
    const intRes = await chatText({
      system: INTENT_SYSTEM,
      user: intentUserPrompt({
        marca: s(ws.nome, 160), categoria: s(lead?.categoria, 80),
        pedido: s(prompt, 900) || "Publicação de marca",
        negocio_inferido: diag ? [
          `nicho=${s(diag.nicho, 100)}`, `público=${s(diag.publico_alvo, 200)}`,
          `posicionamento=${s(diag.posicionamento_recomendado ?? diag.posicionamento_atual, 160)}`,
        ].filter((x) => !/=$/.test(x)).join(" ") : "",
        tipografia: fontesObj ? typoDigestForAD(fontesObj) : "",
        paleta: kit ? colorDigestForAD(kit) : "",
        referencias: refDescs, direcao,
        formato, comTextos: true,
      }),
      maxTokens: 2600, prefer: "groq",
      model: (await cfgGet(ws, "social_modelo_ad", "")) || undefined,
    });
    intentResposta = intRes?.content ?? null;
    intentModelo = intRes?.modelo ?? null;
    intentOut = parseIntentResponse(intRes?.content);
    if (!intentOut) throw new Error("A inteligência criativa não produziu o prompt — tente novamente.");
    intentTecnico = intentTechBlock({
      aspect, comTextos: true, logo: false,
      papeis: refUrls.map((u) => u === typoSpecUrl ? "especime_tipografico"
        : labDesignSel?.urls.includes(u) ? "design"
        : igSel.some((g) => g.url === u) ? "ig" : "manual"),
      igCount: igSel.length,
      designCount: labDesignSel?.urls.length ?? 0,
    });
  }
```

## 2. Seleção de referências (refs.ts — planReferences, trecho)
```ts
export function planReferences(input: {
  manual: ManualRefInput[];
  ig?: IgRefInput[];
  typoSpecUrl?: string | null;
  design?: DesignRefInput[];
  cap: number;
}): RefPlan {
  const { manual, ig = [], typoSpecUrl = null, design = [] } = input;
  const cap = Math.max(1, input.cap);
  const manifest: ManifestEntry[] = [];
  const protectedIdx: number[] = [];
  const modelManual: { url: string; papel: string; idx: number }[] = [];

  manual.forEach((r, i) => {
    const papel = papelRef(r);
    const protegida = r.finalidade === "logo" || (!r.permite_ia && (r.obrigatoria || subjectRef(r)));
    if (protegida) {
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
        motivo: r.permite_ia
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

  // IG — complemento; nunca desloca manual.
  const hasSubject = manual.some(subjectRef);
  const capacidadeIg = hasSubject ? 0 : Math.max(0, cap - modelManual.length - (spec ? 1 : 0));
  const igSel = ig.filter((g) => g.url).slice(0, capacidadeIg);
  const igOut = ig.filter((g) => g.url).slice(capacidadeIg);

  // Biblioteca de design (§D) — prioridade baixa, mas refs SELECIONADAS
  // chegam ao modelo: até 2 vagas garantidas além da sobra de
  // capacidade (antes eram sempre descartadas quando manual+spec+IG
  // esgotavam o cap — §16 auditoria). Referências reais do cliente
  // continuam vencendo guias de estilo na ordem do payload.
  const capacidadeDesign = Math.max(0, cap - modelManual.length - (spec ? 1 : 0) - igSel.length);
  const designSel = design.filter((d) => d.url)
    .slice(0, Math.max(capacidadeDesign, Math.min(2, design.length)));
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
```

## 3. Digest tipográfico (typography-kit.ts:24+)
```ts
export function typoDigestForAD(fontes: Record<string, unknown>): string {
  if (!fontes || typeof fontes !== "object") return "";
  const props = Array.isArray(fontes.propostas)
    ? fontes.propostas.filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    : [];
  const sel = Number(fontes.selecionada);
  const rec = Number(fontes.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const p = props[idx] ?? {};
  const titulo = String(p.titulo ?? fontes.titulo ?? "").trim();
  if (!titulo) return "";
  const texto = String(p.texto ?? fontes.texto ?? titulo).trim() || titulo;
  const pesos = (p.pesos ?? fontes.pesos ?? {}) as Record<string, unknown>;
  const sistema = (p.sistema ?? fontes.sistema ?? {}) as Record<string, unknown>;
  const sysTxt = Object.entries(sistema)
    .filter(([, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => `${k}=${String(v).slice(0, 80)}`).join("; ");
  const aparencia = p.aparencia_imagem ?? fontes.aparencia_imagem;
  return [
    "IDENTIDADE TIPOGRÁFICA APROVADA (obrigatória — não substituir):",
    `títulos: ${familyVisualDesc(titulo)} — peso ${String(pesos.titulo ?? "400")}`,
    texto !== titulo ? `textos: ${familyVisualDesc(texto)} — peso ${String(pesos.texto ?? "400")}` : "família única em todos os papéis",
    sysTxt ? `sistema por função: ${sysTxt}` : "",
    typeof fontes.personalidade === "string" ? `personalidade: ${String(fontes.personalidade).slice(0, 120)}` : "",
    typeof aparencia === "string" ? `aparência tipográfica: ${String(aparencia).slice(0, 400)}` : "",
    "REGRAS: use EXATAMENTE estas famílias e pesos — proibido trocar por",
    "substitutas ou inventar famílias; caixa alta e peso só conforme o",
    "sistema acima; sem sombra/contorno/gradiente/3D como padrão.",
  ].filter(Boolean).join("\n");
}

/**
 * Garante `selecionada`, deriva os campos legados (titulo/texto/pesos/
 * hierarquia/justificativa/sistema/aparencia_imagem) da proposta
 * vigente e registra histórico. Idempotente.
 */
export function normalizeKitFonts(
  fontes: Record<string, unknown>,
  origem: "geracao" | "alternativas" | "selecao" | "edicao-manual" = "geracao",
): Record<string, unknown> {
  const out = { ...fontes };
  const props = Array.isArray(out.propostas)
    ? (out.propostas as Record<string, unknown>[]).filter((p) => p && typeof p === "object")
    : [];
  if (props.length) {
    out.propostas = props;
```

## 4. Digest cromático (color-kit.ts:198+)
```ts
export function colorDigestForAD(kit: Record<string, unknown> | null | undefined): string {
  const cores = recObj(kit?.cores);
  const props = Array.isArray(cores.propostas)
    ? (cores.propostas as CoresProposta[]).filter((p) => p && typeof p === "object") : [];
  const sel = Number(cores.selecionada), rec = Number(cores.recomendada);
  const idx = Number.isInteger(sel) && sel >= 0 && sel < props.length ? sel
    : Number.isInteger(rec) && rec >= 0 && rec < props.length ? rec : 0;
  const vig = props[idx];
  const pal = vig ? proposalPalette(vig) : Object.fromEntries(
    PAPEL_KEYS.map((k) => [k, normHex(cores[k])]).filter(([, v]) => v)) as Record<string, string>;
  const nomes = recObj(cores.nomes);
  const ident = Array.isArray(cores.cores_identificadas ?? kit?.cores_identificadas)
    ? (cores.cores_identificadas ?? kit?.cores_identificadas) as unknown[] : [];
  if (!Object.keys(pal).length) return "";
  const combos = Array.isArray(cores.combinacoes_prop) ? cores.combinacoes_prop
    : Array.isArray(vig?.combinacoes) ? vig.combinacoes
    : Array.isArray(kit?.combinacoes) ? kit!.combinacoes : [];
  const comboTxt = (combos as Record<string, unknown>[]).slice(0, 4).map((c) => {
    const o = recObj(c);
    // Só inclui a combinação se tiver hexes reais — "?" no digest
    // confunde o diretor de arte (bug observado na auditoria v3).
    const fundo = normHex(o.fundo), tit = normHex(o.titulos), txt = normHex(o.textos);
    if (!fundo && !tit && !txt) return "";
    return `${o.contexto ?? "uso"}: fundo ${fundo || "?"}/tit ${tit || "?"}/txt ${txt || "?"}${o.destaque ? `/ac ${o.destaque}` : ""}${o.quando ? ` (${String(o.quando).slice(0, 60)})` : ""}`;
  }).filter(Boolean).join("; ");
  return [
    "IDENTIDADE CROMÁTICA APROVADA (obrigatória — só cores da paleta):",
    Object.entries(pal).map(([k, h]) => {
      const nm = typeof nomes[h] === "string" ? ` "${nomes[h]}"` : "";
      const oficial = ident.some((c) => {
        const o = recObj(c);
        return normHex(o.cor ?? o.hex) === h && (o.obrigatoria === true || o.oficial === true);
      }) ? " [OFICIAL — não alterar]" : "";
      return `${k} ${h}${nm}${oficial}`;
    }).join("; "),
    Array.isArray(cores.auxiliares) && (cores.auxiliares as unknown[]).length
      ? `auxiliares: ${(cores.auxiliares as unknown[]).map(normHex).filter(Boolean).join(", ")}` : "",
    vig?.personalidade || cores.personalidade_cromatica
      ? `personalidade cromática: ${String(vig?.personalidade ?? cores.personalidade_cromatica).slice(0, 140)}` : "",
    vig?.harmonia || cores.harmonia ? `harmonia: ${String(vig?.harmonia ?? cores.harmonia).slice(0, 100)}` : "",
    comboTxt ? `combinações autorizadas: ${comboTxt}` : "",
    "REGRAS: use SÓ cores desta paleta (fotografias reais mantêm suas",
    "cores — não tonalize o produto/ambiente); a combinação é decisão",
    "por peça, não a mesma sempre; títulos não levam automaticamente a",
    "cor mais vibrante; destaque é escasso e intencional; textos ≥4.5:1,",
    "títulos ≥3:1; contraste se resolve com cor/posição/plano gráfico —",
    "nunca com sombra pesada nem filtro sobre a foto.",
  ].filter(Boolean).join("\n");
}

/** Luminância WCAG relativa — "fundo escuro" precisa ser escuro. */
function relLum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
```

## 5. Envio ao modelo de imagem (artgen.ts 49-85 + 189-203)
```ts
async function orImagesCall(
  model: string, prompt: string, images: string[],
  opts: { aspect?: string; quality?: "low" | "medium" | "high" } = {},
  timeoutMs = 150_000,
  diag?: (msg: string) => void,
): Promise<GenImage | null> {
  const key = await getSecret("OPENROUTER_API_KEY");
  if (!key) return null;
  const body: Record<string, unknown> = { model, prompt, output_format: "png" };
  if (opts.aspect) body.aspect_ratio = opts.aspect;
  // quality só é aceita pelos endpoints openai/gpt-image (catálogo /images/models).
  if (opts.quality && /^openai\/gpt-image/.test(model)) body.quality = opts.quality;
  if (images.length) {
    body.input_references = images.slice(0, 16)
      .map((u) => ({ type: "image_url", image_url: { url: u } }));
  }
  const data = await postJson(OR_IMAGES_URL, {
    method: "POST", headers: OR_HEADERS(key), body: JSON.stringify(body),
  }, timeoutMs, 1, diag);
  if (!data) return null;
  const usage = data.usage as Record<string, unknown> | undefined;
  const costUsd = typeof usage?.cost === "number" ? usage.cost : null;
  const arr = Array.isArray(data.data) ? data.data : [];
  for (const img of arr) {
    const o = img && typeof img === "object" ? img as Record<string, unknown> : {};
    if (typeof o.url === "string" && o.url) return { url: o.url, modelo: model, costUsd };
    if (typeof o.b64_json === "string" && o.b64_json) {
      const mt = sniffImageMime(Buffer.from(o.b64_json.slice(0, 88), "base64"))
        ?? (typeof o.media_type === "string" ? o.media_type : "image/png");
      return { url: `data:${mt};base64,${o.b64_json}`, modelo: model, costUsd };
    }
  }
  return null;
}

/** Chat completions + modalities — caminho histórico (gemini via chat).
 * Mantido como fallback para modelos fora do catálogo /images. */
export async function genArtImage(
  prompt: string, refImages: string[], tier: ArtMode,
  opts: { aspect?: string; quality?: "low" | "medium" | "high"; candidates?: string[] } = {},
  diag?: string[],
): Promise<GenImage | null> {
  const models = opts.candidates?.length ? opts.candidates
    : tier === "layers" ? IMG_TIERS.essencial : IMG_TIERS[tier] ?? IMG_TIERS.essencial;
  for (const m of models) {
    const r = await orImageCall(m, prompt, refImages, opts,
      (msg) => diag?.push(`${m.replace(/^.*\//, "")}: ${msg}`)).catch(() => null);
    if (r) return r;
  }
  return null;
}

```
