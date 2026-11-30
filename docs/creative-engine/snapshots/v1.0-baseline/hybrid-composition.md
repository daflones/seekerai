# Hybrid composition (protected refs → composite)

Verbatim source excerpts (file + line numbers refer to `raw/` copies, identical to working tree at snapshot).

## prepareRefs: mirroring, permiteIA edit, mandatory detection

**`raw/pipeline.ts` lines 175–228**

```ts
1|/** Normaliza as referências do usuário: espelha fontes externas no bucket
2| * (URL estável), deriva versão adaptada pela IA quando autorizado e
3| * descreve cada imagem pro Art Director. */
4|async function prepareRefs(
5|  admin: Admin, refs: PostRef[] | undefined, userId: string, tag: string,
6|  maxRefs?: number,
7|): Promise<RefEntry[]> {
8|  const out: RefEntry[] = [];
9|  const lim = maxRefs ?? MAX_REFS;
10|  for (const [i, r] of (refs ?? []).slice(0, lim).entries()) {
11|    const raw = String(r.url ?? "").trim();
12|    if (!raw || raw.length > 2000 || raw.startsWith("javascript:")) continue;
13|    const urls = [raw];
14|    let main = raw;
15|    if (raw.startsWith("http") && !raw.includes("/storage/v1/")) {
16|      const data = await photoToDataUrl(raw);
17|      const ext = data?.includes("image/png") ? "png" : data?.includes("image/webp") ? "webp" : "jpg";
18|      const up = data ? await uploadDataUrl(admin, data, `social/${userId}/refs/${tag}-${i}.${ext}`) : null;
19|      if (up) { main = up; urls.unshift(up); }
20|    }
21|    if (r.permiteIA === true) {
22|      const edited = await editImage(main, r.instrucao?.trim()
23|        || "isolate the main subject, clean edges, ready to composite into a social media design");
24|      if (edited?.url) {
25|        let u = edited.url;
26|        if (u.startsWith("data:")) {
27|          u = (await uploadDataUrl(admin, u, `social/${userId}/refs/${tag}-${i}-ai.png`)) ?? u;
28|        }
29|        if (!urls.includes(u)) urls.unshift(u);
30|      }
31|    }
32|    const fin = String(r.finalidade ?? "decidir");
33|    const obrigatoria = r.obrigatoria === true || fin === "obrigatoria";
34|    const bits = [`referência enviada pelo usuário — finalidade: ${fin}`];
35|    if (r.instrucao?.trim()) bits.push(`instrução do usuário: "${r.instrucao.trim().slice(0, 280)}"`);
36|    if (obrigatoria) bits.push("OBRIGATÓRIA — precisa aparecer na arte final");
37|    bits.push(r.permiteIA === true
38|      ? "modificação por IA AUTORIZADA — se houver versão adaptada (primeira URL), prefira-a"
39|      : "modificação por IA NÃO autorizada — use a foto exatamente como está, sem recriar nem alterar o conteúdo dela");
40|    out.push({ urls: [...new Set(urls)], uso: bits.join(" — "), permite_ia: r.permiteIA === true, obrigatoria });
41|  }
42|  return out;
43|}
44|
45|/** Referências OBRIGATÓRIAS ausentes do spec → viram nota de revisão. */
46|function missingMandatory(spec: ArtSpec, refEntries: RefEntry[]): string[] {
47|  const used = new Set(
48|    spec.slides.flatMap((sl) => sl.layers
49|      .filter((l) => l.type === "image" && l.src).map((l) => String(l.src))));
50|  return refEntries.flatMap((r, i) =>
51|    r.obrigatoria && !r.urls.some((u) => used.has(u))
52|      ? [`- a referência OBRIGATÓRIA IMG${i + 1} (${r.uso.slice(0, 80)}) não apareceu — inclua-a na composição`]
53|      : []);
54|}
```

## protected vs AI refs split (composite trigger)

**`raw/pipeline.ts` lines 718–732**

```ts
1|  // Separa referências: protegidas (aparecem sem alteração → composite)
2|  // vs. liberadas/estéticas (entram como entrada do modelo de imagem).
3|  const protectedIdx: number[] = [];
4|  const aiRefUrls: string[] = [];
5|  const refDescs: string[] = [];
6|  refEntries.forEach((e, i) => {
7|    const r = refs[i] ?? {};
8|    const fin = String(r.finalidade ?? "decidir");
9|    const protected_ = r.permiteIA !== true && (e.obrigatoria || FINALIDADES_PROTEGIDAS.has(fin));
10|    if (protected_) protectedIdx.push(i);
11|    else if (r.permiteIA === true || FINALIDADES_ESTETICAS.has(fin)) aiRefUrls.push(e.urls[0]);
12|    refDescs.push(`REF${i + 1}: ${e.uso}`);
13|  });
14|  const composite = protectedIdx.length > 0;
15|
```

