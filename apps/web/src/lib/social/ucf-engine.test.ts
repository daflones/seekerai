import { describe, expect, it } from "vitest";
import {
  buildUniversalCreativePrompt, findUcfSnapshot, markUcfSnapshotConsumed,
  parseUcfResponse, ucfBenchmarkCreative, ucfPaletteIdentity,
  ucfPlannerUserPrompt, ucfRefRoleLine, ucfSnapshotDrift, ucfTechBlock,
  ucfTypoIdentity, validateUcfPlan, type UcfCreative,
} from "./ucf-engine";

// ── Fixtures de nichos (§22) — identidades DIVERSAS: a estrutura é
// universal, a estética nunca é a do Dumare. Simulados, sem chamadas.
const NICHES: {
  nome: string; categoria: string; personalidade: string;
  fontes: Record<string, unknown>; cores: Record<string, unknown>;
}[] = [
  { nome: "Dumare", categoria: "Restaurante praiano", personalidade: "sofisticada, acolhedora, praiana",
    fontes: { titulo: "Cormorant Garamond", texto: "Manrope", analise: "serifada refinada + geométrica limpa" },
    cores: { primaria: "#00AC88", secundaria: "#00737E", destaque: "#EFB970", fundo_escuro: "#172D43", fundo_claro: "#ECF3F9", texto: "#1D2227" } },
  { nome: "Navalha 44", categoria: "Barbearia", personalidade: "masculina, clássica, direta",
    fontes: { titulo: "Bebas Neue", texto: "Archivo" },
    cores: { primaria: "#1B1B1B", secundaria: "#8A6A3B", destaque: "#C9A227", fundo_escuro: "#111111", fundo_claro: "#F4EDE1", texto: "#2A2A2A" } },
  { nome: "Clínica Serena", categoria: "Psicologia", personalidade: "acolhedora, delicada, confiável",
    fontes: { titulo: "Fraunces", texto: "Karla" },
    cores: { primaria: "#7A9E8E", secundaria: "#B8CBBE", destaque: "#E8B4A0", fundo_escuro: "#3C4A44", fundo_claro: "#F6F4EE", texto: "#33403A" } },
  { nome: "Almeida & Prado", categoria: "Advocacia", personalidade: "institucional, sóbria, autoridade",
    fontes: { titulo: "Playfair Display", texto: "Source Sans 3" },
    cores: { primaria: "#1E3A5F", secundaria: "#8C7851", destaque: "#B99B5F", fundo_escuro: "#16273D", fundo_claro: "#F4F2EC", texto: "#222831" } },
  { nome: "Farma Popular", categoria: "Farmácia", personalidade: "popular, vibrante, jovem",
    fontes: { titulo: "Poppins", texto: "Poppins" },
    cores: { primaria: "#E63946", secundaria: "#457B9D", destaque: "#FFC300", fundo_escuro: "#1D3557", fundo_claro: "#FFFFFF", texto: "#222222" } },
  { nome: "Sorriso Prime", categoria: "Odontologia", personalidade: "técnica, limpa, premium",
    fontes: { titulo: "Montserrat", texto: "Inter" },
    cores: { primaria: "#2AA7C9", secundaria: "#7FD1E8", destaque: "#FFB703", fundo_escuro: "#023047", fundo_claro: "#F8FBFD", texto: "#102A43" } },
  { nome: "Studio Lume", categoria: "Estética", personalidade: "delicada, luminosa, feminina",
    fontes: { titulo: "Cormorant", texto: "Jost" },
    cores: { primaria: "#C98F8F", secundaria: "#E7CFC9", destaque: "#B5838D", fundo_escuro: "#4A3B3B", fundo_claro: "#FBF7F4", texto: "#3E2E2E" } },
  { nome: "TecMais Info", categoria: "Informática", personalidade: "técnica, ágil, direta",
    fontes: { titulo: "Space Grotesk", texto: "IBM Plex Sans" },
    cores: { primaria: "#2563EB", secundaria: "#0EA5E9", destaque: "#22C55E", fundo_escuro: "#0B1220", fundo_claro: "#F1F5F9", texto: "#0F172A" } },
  { nome: "Ateliê Norte", categoria: "Arquitetura", personalidade: "minimalista, autoral, premium",
    fontes: { titulo: "Sora", texto: "Work Sans" },
    cores: { primaria: "#3F4A3C", secundaria: "#A8B5A0", destaque: "#C8733B", fundo_escuro: "#232823", fundo_claro: "#F5F4F0", texto: "#1E211E" } },
  { nome: "Vela Modas", categoria: "Moda", personalidade: "expressiva, editorial, jovem",
    fontes: { titulo: "Archivo Black", texto: "Archivo" },
    cores: { primaria: "#D81B60", secundaria: "#6A1B9A", destaque: "#F9A825", fundo_escuro: "#1A1A2E", fundo_claro: "#FFF8F0", texto: "#212121" } },
];

const creative = (over: Partial<UcfCreative> = {}): UcfCreative => ({
  objetivo_comunicativo: "a proposta da marca",
  conceito_criativo: "conceito autoral",
  sensacao_desejada: "desejo",
  direcao_artistica: "composição equilibrada com respiro",
  direcao_visual: "fotografia",
  textos_da_arte: ["Frase autoral."],
  orientacao_das_referencias: "",
  legenda: "legenda", hashtags: ["#tag"],
  ...over,
});

describe("parseUcfResponse", () => {
  it("aceita JSON puro e rejeita resposta vazia", () => {
    expect(parseUcfResponse(JSON.stringify(creative()))?.conceito_criativo).toBe("conceito autoral");
    expect(parseUcfResponse("{}")).toBeNull();
    expect(parseUcfResponse("nada")).toBeNull();
  });
  it("extrai JSON de resposta com markdown e campos alternativos", () => {
    const r = parseUcfResponse("```json\n" + JSON.stringify({
      objetivo: "x", conceito: "y", direcao: "z", textos: ["a", "b"],
      caption: "cap", hashtags: "#a #b",
    }) + "\n```");
    expect(r?.objetivo_comunicativo).toBe("x");
    expect(r?.textos_da_arte).toEqual(["a", "b"]);
    expect(r?.hashtags).toContain("#a");
  });
  it("exige direção OU conceito — sem ambos é inválido", () => {
    expect(parseUcfResponse(JSON.stringify({ objetivo: "só objetivo" }))).toBeNull();
    expect(parseUcfResponse(JSON.stringify({ conceito: "só conceito" }))).not.toBeNull();
  });
});

describe("identidade oficial inserida pelo código (§9/§10)", () => {
  for (const n of NICHES) {
    it(`${n.categoria}: famílias e HEX exatos vão ao prompt`, () => {
      const typo = ucfTypoIdentity(n.fontes);
      const pal = ucfPaletteIdentity(n.cores);
      expect(typo).toContain(String(n.fontes.titulo));
      if (n.fontes.texto && n.fontes.texto !== n.fontes.titulo) expect(typo).toContain(String(n.fontes.texto));
      expect(pal).toContain(String(n.cores.primaria));
      expect(pal).toContain(String(n.cores.destaque));
      const prompt = buildUniversalCreativePrompt({
        marca: n.nome, contexto: n.categoria, personalidade: n.personalidade,
        formato: "4:5 vertical", identidade_tipografica: typo, paleta: pal,
        creative: creative(), comTextos: true,
      });
      expect(prompt).toContain(String(n.fontes.titulo));
      expect(prompt).toContain(String(n.cores.primaria));
      expect(prompt).toContain(n.nome);
      // Nenhum vazamento da identidade do Dumare (§2).
      if (n.nome !== "Dumare") {
        expect(prompt).not.toContain("Cormorant Garamond");
        expect(prompt).not.toContain("#00AC88");
      }
    });
  }
});

describe("builder universal — montagem condicional (§5/§17)", () => {
  const base = {
    marca: "X", contexto: "lanchonete", personalidade: "vibrante",
    formato: "1:1", identidade_tipografica: "Tipografia: Poppins.",
    paleta: "Paleta:\n#FF0000 — primária",
  };
  it("arte sem texto omite bloco tipográfico de hierarquia e textos (§7)", () => {
    const p = buildUniversalCreativePrompt({ ...base, creative: creative(), comTextos: false });
    expect(p).not.toContain("Textos da publicação");
    expect(p).not.toContain("hierarquia visual com contraste de escala");
    // §7 — sem texto, a identidade TIPOGRÁFICA não entra (a paleta sim)
    expect(p).not.toContain("Tipografia: Poppins.");
    expect(p).toContain("#FF0000");
  });
  it("sem paleta/kit não imprime bloco de identidade", () => {
    const p = buildUniversalCreativePrompt({ ...base, identidade_tipografica: "", paleta: "", creative: creative(), comTextos: true });
    expect(p).not.toContain("Brand Kit aprovado:");
    expect(p).not.toContain("Integre naturalmente essas cores");
  });
  it("textos autorizados do usuário vencem os do planner — exatos", () => {
    const p = buildUniversalCreativePrompt({ ...base, creative: creative(),
      comTextos: true, textos_autorizados: ["Texto do cliente"] });
    expect(p).toContain('"Texto do cliente"');
    expect(p).not.toContain('"Frase autoral."');
  });
  it("não contém coordenadas, pixels ou contagens fixas (§6)", () => {
    const p = buildUniversalCreativePrompt({ ...base, creative: creative(), comTextos: true });
    expect(p).not.toMatch(/\b\d+px\b/);
    expect(p).not.toMatch(/\bx\s*[:=]\s*\d|\by\s*[:=]\s*\d|opacity|abertura f\//i);
  });
});

describe("ucfTechBlock — guards de texto e logo (§16)", () => {
  it("logo OFF gera guarda anti-invenção explícita", () => {
    const t = ucfTechBlock({ aspect: "4:5", comTextos: true, logo: "off", refRoles: [] });
    expect(t).toMatch(/Não invente logotipo/);
    expect(t).toMatch(/marca-d'água|símbolos/);
  });
  it("logo arquivo instrui integração generativa da marca anexada", () => {
    const t = ucfTechBlock({ aspect: "4:5", comTextos: true, logo: "arquivo", refRoles: [] });
    expect(t).toContain("fidelidade total");
    expect(t).toContain("ÚLTIMA imagem de referência");
  });
  it("comTextos off proíbe qualquer texto publicitário", () => {
    const t = ucfTechBlock({ aspect: "4:5", comTextos: false, logo: "off", refRoles: [] });
    expect(t).toMatch(/NÃO contém títulos, legendas, CTAs/);
  });
});

describe("validateUcfPlan — validação local (§18 + refinamento §5)", () => {
  const ctx = { comTextos: true, hexes: ["#00AC88", "#EFB970"], fontes: ["Cormorant Garamond", "Manrope"], refsCount: 3,
    identidade: "Tipografia: Cormorant Garamond para títulos e destaques, e Manrope para textos complementares. Aparência aprovada: refinada." };
  it("planner que propõe tipografia manuscrita fora da identidade → sentença removida", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Composição editorial. Título manuscrito com traço orgânico." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).not.toMatch(/manuscrito|orgânico/i);
    expect(v.issues.some((i) => i.startsWith("corrigido"))).toBe(true);
  });
  it("§4 — estilo manuscrito LEGÍTIMO quando pertence à identidade aprovada", () => {
    const confete = { ...ctx, fontes: ["Dancing Script", "Nunito"],
      identidade: "Tipografia: Dancing Script manuscrita para títulos, e Nunito para textos complementares." };
    const v = validateUcfPlan(confete, creative({
      direcao_artistica: "Título manuscrito delicado sobre fundo claro." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("manuscrito");
  });
  it("§4 — 'pincelada' ilustrativa NÃO é proposta tipográfica", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Pinceladas de tinta turquesa ao fundo da composição." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("Pinceladas");
  });
  it("§5 — família NOMEADA incompatível é detectada e removida", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Composição editorial. Título em Bebas Neue condensada." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).not.toContain("Bebas");
  });
  it("campo inteiramente conflitante → erro de planejamento identificado", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Tipografia manuscrita em brush script orgânico." }));
    expect(v.ok).toBe(false);
    expect(v.issues[0]).toContain("ucf_identity_conflict");
  });
  it("§5 — remove SÓ o HEX estranho; aprovado é preservado", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Fundo #00AC88 com detalhe #FF5500 intenso." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("#00AC88");
    expect(v.creative.direcao_artistica).not.toContain("#FF5500");
  });
  it("artes sem texto: textos do planner são descartados", () => {
    const v = validateUcfPlan({ ...ctx, comTextos: false }, creative());
    expect(v.ok).toBe(true);
    expect(v.creative.textos_da_arte).toEqual([]);
  });
  it("sem direção nem conceito → inválido", () => {
    const v = validateUcfPlan(ctx, creative({ direcao_artistica: "", conceito_criativo: "" }));
    expect(v.ok).toBe(false);
  });
  it("§8 — aviso explícito para texto longo, sem truncar", () => {
    const v = validateUcfPlan(ctx, creative({ textos_da_arte: ["x".repeat(300)] }));
    expect(v.ok).toBe(true);
    expect(v.creative.textos_da_arte[0]).toHaveLength(300); // nunca corte mudo
    expect(v.issues.some((i) => i.includes("240"))).toBe(true);
  });
});

describe("fixture do teste C + user prompt", () => {
  it("ucfBenchmarkCreative reproduz a estrutura do prompt aprovado", () => {
    const c = ucfBenchmarkCreative();
    const prompt = buildUniversalCreativePrompt({
      marca: "Dumare", contexto: "gastro-beach bar em Ilhabela",
      personalidade: "sofisticada, tropical, acolhedora",
      formato: "4:5 vertical",
      identidade_tipografica: ucfTypoIdentity(NICHES[0].fontes),
      paleta: ucfPaletteIdentity(NICHES[0].cores),
      creative: c, comTextos: true,
    });
    // Estrutura do benchmark: marca+contexto+personalidade, identidade
    // explícita com famílias e HEX, textos exatos, liberdade artística.
    expect(prompt).toContain("Cormorant Garamond");
    expect(prompt).toContain("Manrope");
    expect(prompt).toContain("#00AC88");
    expect(prompt).toContain("#EFB970");
    expect(prompt).toContain('"O mar chama.\nA mesa responde."');
    expect(prompt).toContain("liberdade para definir composição");
    expect(prompt).toContain("Entregue a arte finalizada");
  });
  it("user prompt rotula verificado × inferido (§12)", () => {
    const u = ucfPlannerUserPrompt({
      marca: "X", pedido: "post", negocio_verificado: "endereço: Rua A",
      negocio_inferido: "nicho=lifestyle carioca",
    });
    expect(u).toContain("verificado — fatos; CONTEXTO");
    expect(u).toContain("hipótese de IA — NÃO afirme como fato");
    expect(u).toContain("lifestyle carioca");
  });
});

describe("schema real do Brand Kit (§2/§3)", () => {
  const fontesV24 = {
    titulo: "Cormorant Garamond", texto: "Manrope",
    aparencia_imagem: "A tipografia parece refinada, com um contraste suave que comunica sofisticação.",
    personalidade: "sensível e elegante",
    hierarquia: "Cormorant Garamond traz um ar clássico e refinado para os títulos, enquanto Manrope oferece leveza ao texto.",
    propostas: [{ titulo: "Manrope", texto: "Lora", aparencia_imagem: "limpa e moderna — ALTERNATIVA não escolhida" }],
  };
  const coresV24 = {
    primaria: "#00ac88", secundaria: "#00737e", destaque: "#efb970",
    fundo_escuro: "#172d43", fundo_claro: "#ecf3f9", texto: "#1d2227",
    auxiliares: ["#a8d6c8", "#96a0a9"],
    personalidade_cromatica: "expressiva e refrescante",
    nomes: { "#009688": "Turquesa", "#1abc9c": "Turquesa Claro" }, // hexes de OUTRAS cores
    propostas: [{
      cores: { primaria: "#00ac88", secundaria: "#00737e" },
      funcoes: { "#00ac88": "dominante", "#efb970": "destaque" },
    }],
  };
  it("§3 — aparencia_imagem do nível selecionado vence campos errados", () => {
    const t = ucfTypoIdentity(fontesV24);
    expect(t).toContain("Cormorant Garamond");
    expect(t).toContain("Manrope");
    expect(t).toContain("contraste suave que comunica sofisticação");
    expect(t).toContain("sensível e elegante");
    expect(t).not.toContain("ALTERNATIVA não escolhida"); // nunca a proposta não selecionada
  });
  it("§2 — nome só vale para o HEX exato; demais usam descrição local", () => {
    const p = ucfPaletteIdentity(coresV24);
    expect(p).toContain("#00AC88");
    expect(p).toContain("dominante");      // função da proposta selecionada
    expect(p).not.toContain("Turquesa Claro"); // nome de outro HEX não vaza
    expect(p).toContain("#A8D6C8");        // auxiliar aprovada preservada
    expect(p).toContain("expressiva e refrescante");
  });
  it("§2 — fallback conservador: HEX sem nome confiável ganha descrição local", () => {
    const p = ucfPaletteIdentity({ primaria: "#00ac88" });
    expect(p).toMatch(/#00AC88 — \S.*cor primária|#00AC88 — \S.*dominante/);
  });
});

describe("ucfRefRoleLine — papéis e permissões (§9/§15)", () => {
  it("manual sem permissão → fidelidade; com permissão → transformação", () => {
    expect(ucfRefRoleLine(1, { papel: "produto", fonte: "manual", permite_ia: false }))
      .toContain("preserve a fidelidade");
    expect(ucfRefRoleLine(1, { papel: "produto", fonte: "manual", permite_ia: true }))
      .toContain("transformação autorizada");
  });
  it("IG complementa — nunca substitui a principal", () => {
    expect(ucfRefRoleLine(2, { papel: "referencia_instagram", fonte: "instagram" }))
      .toContain("não substitui a referência principal");
  });
});

describe("§5 — falsos positivos tipográficos (regressão)", () => {
  const ctx = { comTextos: true, hexes: ["#00AC88"], fontes: ["Cormorant Garamond", "Manrope"],
    refsCount: 0, identidade: "Tipografia: Cormorant Garamond para títulos, e Manrope para textos." };
  it("palavras comuns NÃO são nomes de fontes", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Composição editorial com interação entre elementos. Podemos explorar a cena em registro empresarial, com relato visual autoral." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("interação");
    expect(v.creative.direcao_artistica).toContain("explorar");
    expect(v.creative.direcao_artistica).toContain("empresarial");
    expect(v.creative.direcao_artistica).toContain("relato");
  });
  it("nome AMBÍGUO com contexto tipográfico conta como proposta", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Composição limpa. Use a fonte Inter nos títulos." }));
    expect(v.creative.direcao_artistica).not.toContain("Inter");
  });
  it("instrução NEGATIVA mencionando fonte é legítima", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Editorial refinado, sem usar fonte Comic Sans nem recursos amadores." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("Comic Sans");
  });
  it("múltiplos conflitos tipográficos na mesma direção", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Direção sólida. Título em Bebas Neue. Textos em Helvetica." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).not.toMatch(/Bebas|Helvetica/);
    expect(v.creative.direcao_artistica).toContain("Direção sólida");
  });
  it("marca sem Brand Kit — fontes aprovadas vazias não panificam tudo", () => {
    const v = validateUcfPlan({ ...ctx, fontes: [], identidade: "" }, creative({
      direcao_artistica: "Composição editorial limpa e contemporânea." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("editorial");
  });
});

describe("§6 — conflitos cromáticos", () => {
  const ctx = { comTextos: true, hexes: ["#00AC88"], fontes: ["Manrope"],
    refsCount: 0, identidade: "#00AC88 — turquesa vibrante, dominante." };
  it("HEX estranho + nome de cor → conflito, NÃO gera", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Cena praiana. Utilize laranja intenso #FF5500 como fundo dominante." }));
    expect(v.ok).toBe(false);
    expect(v.issues.some((i) => i.includes("ucf_identity_conflict"))).toBe(true);
  });
  it("HEX estranho sozinho → remoção cirúrgica", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Cena com detalhe #FF5500 discreto. Composição limpa." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).not.toContain("#FF5500");
    expect(v.creative.direcao_artistica).toContain("Composição limpa");
  });
  it("cor natural de cena SEM hex estranho → legítima", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Pôr-do-sol laranja intenso sobre o mar, camarões dourados no prato." }));
    expect(v.ok).toBe(true);
    expect(v.creative.direcao_artistica).toContain("laranja");
  });
  it("nome de cor APROVADA + hex estranho → só remove o código", () => {
    const v = validateUcfPlan(ctx, creative({
      direcao_artistica: "Detalhe turquesa #FF5500." }));
    expect(v.ok).toBe(true); // "turquesa" está na identidade → não conflita
    expect(v.creative.direcao_artistica).not.toContain("#FF5500");
  });
});

describe("§4 — describeHex via paleta (luminosidade/croma)", () => {
  it("neutros ganham tinta, não nome cromático errado", () => {
    const p = ucfPaletteIdentity({
      primaria: "#00ac88", fundo_claro: "#ecf3f9", texto: "#1d2227", destaque: "#efb970",
    });
    expect(p).toContain("branco frio levemente azulado");
    expect(p).toMatch(/grafite escuro/);
    expect(p).toMatch(/dourado.*suave/);
    expect(p).toContain("turquesa");
  });
  it("paleta é repertório, não obrigação", () => {
    const p = ucfPaletteIdentity({ primaria: "#00ac88" });
    expect(p).toContain("não é necessário utilizar todas as cores");
  });
});

describe("§8 — snapshot helpers (Gerar com este prompt)", () => {
  const previews = [
    { id: "s1", wsId: "ws-a", snapshot: {} },
    { id: "s1", wsId: "ws-b", snapshot: {} }, // id colide, ws diferente
    { id: "s2", wsId: "ws-a", snapshot: {} },
  ];
  it("escopo de workspace — snapshot de outro cliente não reutiliza", () => {
    expect(findUcfSnapshot(previews, "s1", "ws-a")!.wsId).toBe("ws-a");
    expect(findUcfSnapshot(previews, "s1", "ws-c")).toBeUndefined();
  });
  it("consumo único — marca e bloqueia reutilização", () => {
    const marcado = markUcfSnapshotConsumed(previews, "s1", "ws-a", "https://img/1.png");
    const s1a = findUcfSnapshot(marcado, "s1", "ws-a")!;
    expect(s1a.consumido).toBe(true);
    expect(s1a.gerado_url).toBe("https://img/1.png");
    expect(findUcfSnapshot(marcado, "s1", "ws-b")!.consumido).toBeUndefined(); // outro ws intacto
  });
  it("drift — identidade, refs e coerência interna", () => {
    const snap = {
      formato: "portrait", ratio: "4:5", prompt_enviado: "p",
      identidade: { tipografia: "T", paleta: "P" },
      referencias: [{ url: "u1" }, { url: "u2" }],
      params: { aspect_ratio: "4:5", quality: "high" },
    };
    expect(ucfSnapshotDrift(snap, { tipografia: "T", paleta: "P", refUrls: ["u1", "u2"] })).toEqual([]);
    expect(ucfSnapshotDrift(snap, { tipografia: "T2", paleta: "P", refUrls: ["u1", "u2"] })[0]).toContain("tipografia");
    expect(ucfSnapshotDrift(snap, { tipografia: "T", paleta: "P", refUrls: ["u2", "u1"] })[0]).toContain("referências"); // ordem importa
    expect(ucfSnapshotDrift({ ...snap, params: { aspect_ratio: "1:1" } },
      { tipografia: "T", paleta: "P", refUrls: ["u1", "u2"] })[0]).toContain("divergem");
  });
});

// ── §1 dados comerciais + §7 pedido livre ─────────────────────
describe("comunicação criativa — dados comerciais e pedido livre", () => {
  const baseCtx = { comTextos: true, hexes: [] as string[], fontes: [] as string[], refsCount: 0 };
  const plan = (textos: string[]): import("./ucf-engine").UcfCreative => ({
    objetivo_comunicativo: "convite", conceito_criativo: "cena de mesa", sensacao_desejada: "vontade",
    direcao_artistica: "mesa à beira-mar", direcao_visual: "foto", textos_da_arte: textos,
    orientacao_das_referencias: "", legenda: "leg", hashtags: [],
  });

  it("endereço verificado repetido na arte sem pedido de localização → aviso", () => {
    const v = validateUcfPlan({
      ...baseCtx,
      negocio_verificado: "endereço: Posto 3 - Av. Atlântica - Copacabana, Rio de Janeiro",
      pedido: "valorizar a experiência gastronômica",
    }, plan(["Venha ao Posto 3 da Av. Atlântica em Copacabana"]));
    expect(v.issues.some((i) => /dados comerciais/.test(i))).toBe(true);
  });

  it("pedido de visitação legitima endereço na arte", () => {
    const v = validateUcfPlan({
      ...baseCtx,
      negocio_verificado: "endereço: Posto 3 - Av. Atlântica - Copacabana, Rio de Janeiro",
      pedido: "campanha de visitação — venha conhecer o posto",
    }, plan(["Venha ao Posto 3 da Av. Atlântica em Copacabana"]));
    expect(v.issues.some((i) => /dados comerciais/.test(i))).toBe(false);
  });

  it("assinatura curta com 1-2 tokens do endereço não dispara aviso", () => {
    const v = validateUcfPlan({
      ...baseCtx,
      negocio_verificado: "endereço: Posto 3 - Av. Atlântica - Copacabana, Rio de Janeiro",
      pedido: "experiência gastronômica",
    }, plan(["Quiosque Dumare · Posto 3"]));
    expect(v.issues.some((i) => /dados comerciais/.test(i))).toBe(false);
  });

  it("pedido_livre orienta o planner a escolher tema variado", () => {
    const u = ucfPlannerUserPrompt({ marca: "X", pedido: "Publicação de marca", pedido_livre: true });
    expect(u).toContain("Objetivo livre");
    expect(u).toContain("VOCÊ escolhe o tema");
  });
});

describe("resolveEngine — UCF como motor padrão (universalização)", () => {
  it("UCF é o padrão: vazio, 'ucf' e valores desconhecidos resolvem ucf", async () => {
    const { resolveEngine } = await import("./pipeline");
    expect(resolveEngine("", true)).toBe("ucf");
    expect(resolveEngine("ucf", true)).toBe("ucf");
    expect(resolveEngine("xyz", true)).toBe("ucf");
  });

  it("override explícito por espaço vence o padrão — sem allowlist", async () => {
    const { resolveEngine } = await import("./pipeline");
    expect(resolveEngine("v4", true)).toBe("v4");
    expect(resolveEngine("intent", true)).toBe("intent");
  });

  it("kill-switch global (social_ucf_enabled=0) derruba só o ucf", async () => {
    const { resolveEngine } = await import("./pipeline");
    expect(resolveEngine("ucf", false)).toBe("v4");
    expect(resolveEngine("", false)).toBe("v4");
    expect(resolveEngine("v4", false)).toBe("v4");
    expect(resolveEngine("intent", false)).toBe("intent");
  });
});

describe("robustez universal — leads novos e kits incompletos (§4/§8)", () => {
  it("contexto mínimo (lead recém-criado) produz prompt válido", () => {
    // ucfContext deriva pedido_livre=true de pedido vazio — replica o ctx real.
    const u = ucfPlannerUserPrompt({ marca: "Barbearia Nova", pedido: "Publicação de marca", pedido_livre: true });
    expect(u).toContain("MARCA: Barbearia Nova");
    expect(u).toContain("Objetivo livre");
    expect(u).toContain("Sem referências visuais");
    expect(u).not.toContain("undefined");
    expect(u).not.toContain("null");
  });

  it("sem pedido → pedido_livre ativa escolha de tema pelo planner", () => {
    const u = ucfPlannerUserPrompt({ marca: "Clínica X", pedido: "", pedido_livre: true });
    expect(u).toContain("VOCÊ escolhe o tema");
  });

  it("identidade com kit nulo/ausente não quebra nem inventa", () => {
    expect(ucfTypoIdentity(null)).toBe("");
    expect(ucfTypoIdentity(undefined)).toBe("");
    expect(ucfPaletteIdentity(null)).toBe("");
    expect(ucfPaletteIdentity({})).toBe("");
  });

  it("kit incompleto (só cores) gera identidade parcial sem fontes", () => {
    const id = ucfPaletteIdentity({ primaria: "#123456" });
    expect(id).toContain("#123456");
    expect(ucfTypoIdentity({})).toBe("");
  });
});

describe("parseUcfResponse — entradas patológicas do modelo", () => {
  it("JSON profundamente aninhado não propaga RangeError — devolve null", () => {
    // V8 estoura a pilha no JSON.parse de aninhamento extremo; o parser
    // deve capturar qualquer erro de parse, inclusive RangeError.
    const deep = `{"a":${"{".repeat(120000)}"x"${"}".repeat(120000)}}`;
    expect(() => parseUcfResponse(deep)).not.toThrow();
    expect(parseUcfResponse(deep)).toBeNull();
  });

  it("resposta não-JSON e truncada devolvem null sem exceção", () => {
    expect(parseUcfResponse("desculpe, não consigo")).toBeNull();
    expect(parseUcfResponse('{"objetivo_comunicativo":"abc","conceito_criativo":"x')).toBeNull();
    expect(parseUcfResponse(null)).toBeNull();
    expect(parseUcfResponse(42)).toBeNull();
  });
});
