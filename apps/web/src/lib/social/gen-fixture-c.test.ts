// Gera o Fixture C (§11) a partir do Brand Kit V24 REAL — execução local, sem chamadas pagas.
import { describe, it } from "vitest";
import * as fs from "fs";
import {
  buildUniversalCreativePrompt, ucfBenchmarkCreative, ucfPaletteIdentity,
  ucfPlannerUserPrompt, ucfRefRoleLine, ucfTechBlock, ucfTypoIdentity, validateUcfPlan,
} from "./ucf-engine";

const KIT = JSON.parse(fs.readFileSync(
  "../../evidence/social/universal-creative-framework-v1/brandkit-v24-real.json", "utf8")).kit;

const sugest = {
  tema: "Cerâmica artesanal: o processo do barro à peça final",
  tipo: "carrossel",
  formato: "4:5",
  textos: ["Do barro à peça final", "Cerâmica feita à mão, com propósito"],
};

describe("fixture C — Brand Kit V24 real", () => {
  it("gera evidências", () => {
    const creative = ucfBenchmarkCreative({ tema: sugest.tema, textos: sugest.textos });
    const ctx = {
      comTextos: true, comImagem: true, formato: sugest.formato, modo: "postagem",
      fontes: [KIT.fontes.titulo, KIT.fontes.texto].filter(Boolean),
      hexes: [KIT.cores.primaria, KIT.cores.secundaria, KIT.cores.destaque,
        KIT.cores.fundo_escuro, KIT.cores.fundo_claro, KIT.cores.texto].filter(Boolean),
      identidade: `${ucfTypoIdentity(KIT.fontes)}\n${ucfPaletteIdentity(KIT.cores)}`,
      refsCount: 3,
    };
    const v = validateUcfPlan(ctx, creative);
    const refEntries = [
      { url: "manual-1.jpg", papel: "produto", fonte: "manual", permite_ia: false, descricao: "peça de cerâmica esmaltada turquesa" },
      { url: "manual-2.jpg", papel: "ambiente", fonte: "manual", permite_ia: true, descricao: "atelier com torno de cerâmica" },
      { url: "ig-1.jpg", papel: "referencia_instagram", fonte: "instagram", permite_ia: true, descricao: "post anterior bem avaliado" },
    ];
    const refsOrientacao = refEntries.map((e, i) => ucfRefRoleLine(i + 1, e)).join("\n");
    const prompt = buildUniversalCreativePrompt({
      marca: "Dumare Gastrô Praiana",
      contexto: "restaurante de gastronomia praiana à beira-mar",
      personalidade: "sofisticada, acolhedora e sensorial",
      formato: "4:5 vertical",
      identidade_tipografica: ucfTypoIdentity(KIT.fontes),
      paleta: ucfPaletteIdentity(KIT.cores),
      creative: v.creative, comTextos: true, temReferencias: true,
      orientacao_refs_codigo: refsOrientacao,
      restricoes: [
        "Use apenas fatos fornecidos no briefing — não invente preços, pratos, endereços ou datas.",
        "A marca oficial é aplicada como arquivo — não desenhe logotipo.",
      ],
    });
    const tech = ucfTechBlock({
      aspect: "square", comTextos: true, logo: "arquivo",
      refRoles: refEntries.map((e, i) => ucfRefRoleLine(i + 1, e)),
    });
    const userPrompt = ucfPlannerUserPrompt({
      marca: "Dumare Gastrô Praiana", categoria: "restaurante de gastronomia praiana",
      pedido: sugest.tema, formato: "4:5 vertical", comTextos: true,
      posicionamento: KIT.posicionamento,
      personalidade: Array.isArray(KIT.personalidade) ? KIT.personalidade.join(", ") : KIT.personalidade,
      tom_voz: JSON.stringify(KIT.tom_voz ?? {}).slice(0, 400),
      direcao_arte: JSON.stringify(KIT.direcao_arte ?? {}).slice(0, 600),
      tipografia: ucfTypoIdentity(KIT.fontes), paleta: ucfPaletteIdentity(KIT.cores),
      referencias: refEntries.map((e, i) => ucfRefRoleLine(i + 1, e)),
    });
    const out = "evidence/social/universal-creative-framework-v1";
    fs.writeFileSync(`../../${out}/03-PROMPT-UNIVERSAL-FIXTURE-C.txt`,
      `=== PROMPT UNIVERSAL (builder, Brand Kit V24 real) ===\n\n${prompt}\n\n=== BLOCO TÉCNICO (injetado pelo código) ===\n\n${tech}\n`);
    fs.writeFileSync(`../../${out}/05-USER-PROMPT-PLANNER.txt`, userPrompt);
    fs.writeFileSync(`../../${out}/06-VALIDACAO-FIXTURE-C.json`, JSON.stringify(v.issues, null, 2));
    console.log("PROMPT:\n" + prompt);
    console.log("len=" + prompt.length + " issues=" + JSON.stringify(v.issues));
  });
});
