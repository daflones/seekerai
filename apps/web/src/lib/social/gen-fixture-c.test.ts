// Fixture C (§11 + validação final §1/§2) — condições EXATAS do
// Benchmark SeekerAI 1, Brand Kit V24 real, sem chamadas pagas e sem
// geração de imagem. Fonte única de formato: ASPECT_TXT/ASPECT_RATIO
// (mesmos mapas usados por preview, snapshot e payload do provedor).
import { describe, expect, it } from "vitest";
import * as fs from "fs";
import {
  buildUniversalCreativePrompt, ucfBenchmarkCreative, ucfPaletteIdentity,
  ucfPlannerUserPrompt, ucfRefRoleLine, ucfTechBlock, ucfTypoIdentity, validateUcfPlan,
} from "./ucf-engine";

const KIT = JSON.parse(fs.readFileSync(
  "../../evidence/social/universal-creative-framework-v1/brandkit-v24-real.json", "utf8")).kit;

import { ASPECT_RATIO, ASPECT_TXT } from "./formats";

// Benchmark SeekerAI 1 — condições reais registradas na auditoria.
const FORMATO = "portrait";
const PEDIDO = "Crie uma publicação que valorize a experiência gastronômica do Quiosque Dumare à beira-mar.";
// As 4 referências do benchmark, na ordem exata (ig-5, ig-8, ig-2, ig-1).
const IG_REFS = ["ig-5.jpg", "ig-8.jpg", "ig-2.jpg", "ig-1.jpg"].map((url) => ({
  url: `https://instagram.local/quiosquedumare/${url}`,
  papel: "referencia_instagram", fonte: "instagram",
}));

describe("fixture C — condições exatas do Benchmark SeekerAI 1", () => {
  it("gera evidências", () => {
    const creative = ucfBenchmarkCreative();
    const identTipo = ucfTypoIdentity(KIT.fontes);
    const identCor = ucfPaletteIdentity(KIT.cores);
    const ctx = {
      comTextos: true,
      fontes: [KIT.fontes.titulo, KIT.fontes.texto].filter(Boolean),
      hexes: [KIT.cores.primaria, KIT.cores.secundaria, KIT.cores.destaque,
        KIT.cores.fundo_escuro, KIT.cores.fundo_claro, KIT.cores.texto,
        ...(KIT.cores.auxiliares ?? [])].filter(Boolean).map((h: string) => h.toUpperCase()),
      identidade: `${identTipo}\n${identCor}`,
      refsCount: IG_REFS.length,
    };
    const v = validateUcfPlan(ctx, creative);
    const aspect = ASPECT_TXT[FORMATO];
    const ratio = ASPECT_RATIO[FORMATO];
    const prompt = buildUniversalCreativePrompt({
      marca: "Quiosque Dumare",
      contexto: "restaurante de frutos do mar e gastro-beach bar à beira-mar",
      personalidade: Array.isArray(KIT.personalidade) ? KIT.personalidade.join(", ") : "",
      formato: aspect,
      identidade_tipografica: identTipo,
      paleta: identCor,
      creative: v.creative, comTextos: true, temReferencias: true,
      kit_aprovado: true,
      restricoes: [
        "Baseie-se apenas em informações verificadas — não afirme endereço, produtos, preços, serviços, eventos, garantias ou resultados não confirmados.",
      ],
    });
    // Logo DESATIVADO no benchmark → guarda anti-invenção (não "arquivo").
    const tech = ucfTechBlock({
      aspect, comTextos: true, logo: "off",
      refRoles: IG_REFS.map((e, i) => ucfRefRoleLine(i + 1, e)),
    });
    const userPrompt = ucfPlannerUserPrompt({
      marca: "Quiosque Dumare", categoria: "restaurante de frutos do mar",
      pedido: PEDIDO, formato: aspect, comTextos: true,
      posicionamento: KIT.posicionamento,
      personalidade: Array.isArray(KIT.personalidade) ? KIT.personalidade.join(", ") : KIT.personalidade,
      // Saída real do kitFieldText (pipeline) sobre o kit V24 — verbatim.
      tom_voz: "fazer: contar histórias sobre os pratos, promover interações amigáveis; emojis: moderado; estilo: conversacional e convidativo; evitar: jargão técnico excessivo, tom excessivamente promocional; formalidade: equilibrado; vocabulario: fresh, delicioso, vibrante, cultural, experiência, baía, frescor; personalidade: descontraída e acolhedora, mas com intensidade na oferta.",
      direcao_arte: "ctas: intensidade média — comunicativas, mas sem exagero.; fazer: explorar ambientes vibrantes e naturais, capturar a alegria e a energia do espaço, usar planos abertos e closes de pratos nutritivos, criar composições que conte a história da marca através de cada elemento visual.; evitar: fotos excessivamente editadas, uso de elementos estereotipados ou clichês de restaurante, composições que não respeitam o espaço negativo, tipografia pesada ou carregada que comprometa a leitura.; densidade: leve; fotografia: Princípios de naturalidade e realismo, priorizando texturas autênticas dos pratos, além de capturar a atmosfera descontraída e vibrante do ambiente.",
      tipografia: identTipo, paleta: identCor,
      referencias: IG_REFS.map((e, i) => ucfRefRoleLine(i + 1, e)),
    });
    const promptEnviado = [prompt, tech].filter(Boolean).join("\n\n");
    const payload = {
      endpoint: "POST https://openrouter.ai/api/v1/images",
      body: {
        model: "openai/gpt-image-2.6-sunburst",
        prompt: promptEnviado,
        output_format: "png", aspect_ratio: ratio, quality: "high",
        input_references: IG_REFS.map((r) => ({ type: "image_url", image_url: { url: r.url } })),
      },
    };
    const out = "evidence/social/universal-creative-framework-v1";
    fs.writeFileSync(`../../${out}/03-PROMPT-UNIVERSAL-FIXTURE-C.txt`,
      `=== CONDIÇÕES (Benchmark SeekerAI 1) ===\nformato: portrait (4:5) · canvas: ${aspect} · ratio: ${ratio}\n` +
      `refs: 4 Instagram (ig-5, ig-8, ig-2, ig-1) · logo: OFF · qualidade: high · sunburst\n\n` +
      `=== PROMPT UNIVERSAL (builder, Brand Kit V24 real) ===\n\n${prompt}\n\n` +
      `=== BLOCO TÉCNICO (injetado pelo código) ===\n\n${tech}\n`);
    fs.writeFileSync(`../../${out}/05-USER-PROMPT-PLANNER.txt`, userPrompt);
    fs.writeFileSync(`../../${out}/06-VALIDACAO-FIXTURE-C.json`, JSON.stringify(v.issues, null, 2));
    fs.writeFileSync(`../../${out}/08-PAYLOAD-SIMULADO.json`, JSON.stringify(payload, null, 2));
    console.log("len prompt=" + prompt.length + " enviado=" + promptEnviado.length +
      " issues=" + JSON.stringify(v.issues));
    // Invariantes do benchmark — o fixture deve corresponder.
    expect(prompt).toContain("4:5 vertical");
    expect(tech).toContain(`CANVAS: ${aspect}`);
    expect(tech).toContain("Referências anexadas (4)");
    expect(tech).not.toContain("arquivo");           // logo OFF → sem "aplicada como arquivo"
    expect(tech).toContain("Não invente logotipo"); // guarda anti-invenção
    expect(payload.body.aspect_ratio).toBe("4:5");
    expect(payload.body.input_references).toHaveLength(4);
    expect(v.ok).toBe(true);
  });
});
