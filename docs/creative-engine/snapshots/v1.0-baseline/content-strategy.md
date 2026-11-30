# Content strategy / planning prompts

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## runPlanJob system+user prompt

**`raw/pipeline.ts` lines 1704–1795**

```ts
1|export async function runPlanJob(jobId: string): Promise<void> {
2|  const admin = createSupabaseAdminClient();
3|  const { data: job } = await admin.from("social_jobs").select("*").eq("id", jobId).maybeSingle();
4|  if (!job || job.status !== "running") return;
5|  try {
6|    const ctx = await loadContext(admin, String(job.workspace_id), String(job.user_id));
7|    if (!ctx) throw new Error("Espaço de trabalho não encontrado.");
8|    const { workspace: ws, kit, diag, prefs } = ctx;
9|    const input = (job.input ?? {}) as {
10|      semanas?: number; postsPorSemana?: number; inicio?: string;
11|      config?: Record<string, unknown>;
12|    };
13|    const semanas = Math.min(6, Math.max(1, input.semanas ?? 1));
14|    const pps = Math.min(10, Math.max(1, input.postsPorSemana ?? 4));
15|    const inicio = typeof input.inicio === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.inicio)
16|      ? input.inicio : new Date().toISOString().slice(0, 10);
17|    const total = semanas * pps;
18|
19|    await report(admin, jobId, 15, "Estudando a marca");
20|    const recentes = await admin.from("social_plan_items").select("tema")
21|      .eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(20)
22|      .then((r) => (r.data ?? []).map((p) => s(p.tema, 100)).filter(Boolean));
23|    const postsRecentes = await admin.from("social_posts").select("objetivo,caption")
24|      .eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(10)
25|      .then((r) => (r.data ?? []).map((p) => s(p.objetivo ?? p.caption, 120)).filter(Boolean));
26|
27|    await report(admin, jobId, 35, `Planejando ${total} publicações`);
28|    const res = await chatText({
29|      system: [
30|        "Você é um planejador de conteúdo sênior de social media.",
31|        `Monte uma programação de ${total} posts (${pps}/semana por ${semanas} semana(s))`,
32|        "para esta marca. Distribua os pilares de forma inteligente pro nicho",
33|        "(autoridade, comercial, educativo, relacionamento, conversão) — não",
34|        "repita temas nem fórmulas. JSON puro:",
35|        '{"items":[{"data":"YYYY-MM-DD","tema":"...","pilar":"...","objetivo":"...",',
36|        '"formato":"feed|portrait|story|carousel","conceito":"1 frase criativa",',
37|        '"title":"frase da arte","body":"apoio curto","cta":"chamada",',
38|        '"caption":"legenda completa","hashtags":"#tag #tag","roteiro":"1 frase",',
39|        '"direcao_arte":"instrução visual pro designer"}]}',
40|        `Datas a partir de ${inicio}, distribuídas na semana (não todos no mesmo dia).`,
41|        "Sem inventar promoções/datas comerciais — campanhas só se vierem no briefing.",
42|      ].join("\n"),
43|      user: [
44|        `MARCA: ${s(ws.nome, 160)}`,
45|        kit ? `BRAND KIT: ${JSON.stringify(kit).slice(0, 3500)}` : "",
46|        diag ? `DIAGNÓSTICO: ${JSON.stringify({ nicho: diag.nicho, publico_alvo: diag.publico_alvo, oportunidades_conteudo: diag.oportunidades_conteudo }).slice(0, 2000)}` : "",
47|        input.config?.briefing ? `BRIEFING: ${s(input.config.briefing, 1500)}` : "",
48|        input.config?.campanhas ? `CAMPANHAS CONFIRMADAS: ${s(input.config.campanhas, 1500)}` : "",
49|        recentes.length || postsRecentes.length
50|          ? `NÃO REPETIR (temas já usados): ${[...recentes, ...postsRecentes].slice(0, 20).join(" | ")}` : "",
51|        Object.keys(prefs).length ? `PREFERÊNCIAS: ${JSON.stringify(prefs).slice(0, 600)}` : "",
52|      ].filter(Boolean).join("\n"),
53|      maxTokens: Math.min(8000, 1200 + total * 420),
54|    });
55|    const parsed = parseJson<{ items?: unknown[] }>(res?.content);
56|    const items = (Array.isArray(parsed?.items) ? parsed!.items : [])
57|      .map((it) => (it && typeof it === "object" ? it : {}) as Record<string, unknown>)
58|      .slice(0, total);
59|    if (!items.length) throw new Error("O planejamento não saiu — tente novamente.");
60|
61|    await report(admin, jobId, 78, "Gravando o calendário");
62|    const { data: plan, error } = await admin.from("social_plans").insert({
63|      workspace_id: ws.id, user_id: ws.user_id,
64|      periodo_inicio: inicio, semanas, posts_por_semana: pps,
65|      config: input.config ?? {},
66|    }).select("id").single();
67|    if (error || !plan) throw new Error("Falha ao salvar o planejamento.");
68|    const rows = items.map((it, i) => ({
69|      plan_id: plan.id, workspace_id: ws.id, user_id: ws.user_id,
70|      data: /^\d{4}-\d{2}-\d{2}$/.test(String(it.data ?? "")) ? String(it.data) : null,
71|      tema: s(it.tema, 300) || null,
72|      pilar: s(it.pilar, 120) || null,
73|      objetivo: s(it.objetivo, 300) || null,
74|      formato: ["feed", "portrait", "story", "carousel", "reels_cover"].includes(String(it.formato))
75|        ? String(it.formato) : "feed",
76|      conceito: s(it.conceito, 800) || null,
77|      copy: { title: s(it.title, 120) || undefined, body: s(it.body, 300) || undefined, cta: s(it.cta, 80) || undefined },
78|      caption: s(it.caption, 4000) || null,
79|      hashtags: s(it.hashtags, 1000) || null,
80|      roteiro: s(it.roteiro, 3000) || null,
81|      direcao_arte: s(it.direcao_arte, 2000) || null,
82|      status: "planejado",
83|      ordem: i,
84|    }));
85|    await admin.from("social_plan_items").insert(rows);
86|    await jobDone(admin, jobId, { planId: plan.id, items: rows.length }, res?.modelo);
87|  } catch (e) {
88|    await jobError(admin, jobId, e instanceof Error ? e.message : "Falha no planejamento.");
89|  }
90|}
91|
92|/** Replaneja UM item do calendário (mesmo contexto do runPlanJob) —
```

## regenPlanItem prompt

**`raw/pipeline.ts` lines 1795–1855**

```ts
1|/** Replaneja UM item do calendário (mesmo contexto do runPlanJob) —
2| * regenera tema/copy/direção mantendo data, ordem e plano. */
3|export async function regenPlanItem(itemId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
4|  const admin = createSupabaseAdminClient();
5|  const { data: item } = await admin.from("social_plan_items")
6|    .select("id,workspace_id,data,formato,tema")
7|    .eq("id", itemId).eq("user_id", userId).maybeSingle();
8|  if (!item) return { ok: false, error: "Item não encontrado." };
9|  const ctx = await loadContext(admin, String(item.workspace_id), userId);
10|  if (!ctx) return { ok: false, error: "Espaço de trabalho não encontrado." };
11|  const { workspace: ws, kit, diag, prefs } = ctx;
12|  const recentes = await admin.from("social_plan_items").select("tema")
13|    .eq("workspace_id", ws.id).neq("id", itemId)
14|    .order("created_at", { ascending: false }).limit(20)
15|    .then((r) => (r.data ?? []).map((p) => s(p.tema, 100)).filter(Boolean));
16|  const res = await chatText({
17|    system: [
18|      "Você é um planejador de conteúdo sênior de social media.",
19|      "Reescreva UM item do calendário com um tema NOVO (o anterior foi rejeitado).",
20|      "JSON puro:",
21|      '{"item":{"tema":"...","pilar":"...","objetivo":"...",',
22|      '"formato":"feed|portrait|story|carousel","conceito":"1 frase criativa",',
23|      '"title":"frase da arte","body":"apoio curto","cta":"chamada",',
24|      '"caption":"legenda completa","hashtags":"#tag #tag","roteiro":"1 frase",',
25|      '"direcao_arte":"instrução visual pro designer"}}',
26|      "Sem inventar promoções/datas comerciais.",
27|    ].join("\n"),
28|    user: [
29|      `MARCA: ${s(ws.nome, 160)}`,
30|      kit ? `BRAND KIT: ${JSON.stringify(kit).slice(0, 3500)}` : "",
31|      diag ? `DIAGNÓSTICO: ${JSON.stringify({ nicho: diag.nicho, publico_alvo: diag.publico_alvo, oportunidades_conteudo: diag.oportunidades_conteudo }).slice(0, 2000)}` : "",
32|      `ITEM ANTERIOR (rejeitado): ${s(item.tema, 200)}`,
33|      recentes.length ? `NÃO REPETIR (temas já usados): ${recentes.slice(0, 20).join(" | ")}` : "",
34|      Object.keys(prefs).length ? `PREFERÊNCIAS: ${JSON.stringify(prefs).slice(0, 600)}` : "",
35|    ].filter(Boolean).join("\n"),
36|    maxTokens: 1600,
37|  });
38|  const it = parseJson<{ item?: Record<string, unknown> }>(res?.content)?.item;
39|  if (!it) return { ok: false, error: "A nova proposta não saiu — tente novamente." };
40|  const { error } = await admin.from("social_plan_items").update({
41|    tema: s(it.tema, 300) || item.tema,
42|    pilar: s(it.pilar, 120) || null,
43|    objetivo: s(it.objetivo, 300) || null,
44|    formato: ["feed", "portrait", "story", "carousel", "reels_cover"].includes(String(it.formato))
45|      ? String(it.formato) : item.formato ?? "feed",
46|    conceito: s(it.conceito, 800) || null,
47|    copy: { title: s(it.title, 120) || undefined, body: s(it.body, 300) || undefined, cta: s(it.cta, 80) || undefined },
48|    caption: s(it.caption, 4000) || null,
49|    hashtags: s(it.hashtags, 1000) || null,
50|    roteiro: s(it.roteiro, 3000) || null,
51|    direcao_arte: s(it.direcao_arte, 2000) || null,
52|  }).eq("id", itemId).eq("user_id", userId);
53|  return error ? { ok: false, error: "Não foi possível salvar." } : { ok: true };
54|}
55|
56|/** Reescreve só a legenda+hashtags de um item (mantém tema/copy/arte). */
57|export async function regenPlanItemCaption(itemId: string, userId: string): Promise<{ ok: boolean; error?: string }> {
58|  const admin = createSupabaseAdminClient();
59|  const { data: item } = await admin.from("social_plan_items")
60|    .select("id,workspace_id,tema,pilar,objetivo,copy,caption")
61|    .eq("id", itemId).eq("user_id", userId).maybeSingle();
```

