import { describe, expect, it } from "vitest";

// Smoke test do Typography Studio com fixture no formato real do kit V9
// (3 propostas + sistema + histórico). Renderização estática server-side —
// não carrega fontes nem chama APIs; valida que as propostas viram cards
// e que kits legados não quebram.

const V9_FONTES = {
  titulo: "Playfair Display", texto: "Manrope",
  pesos: { titulo: "700", texto: "400" },
  recomendada: 1, selecionada: 1,
  historico: [{ origem: "geracao", quando: "2026-12-02T11:53:26.446Z" }],
  propostas: [
    {
      nome: "Classe e Modernidade", personalidade: "contemporânea e limpa",
      titulo: "Cormorant Garamond", texto: "Lora",
      pesos: { titulo: "700", texto: "400" },
      sistema: { destaque: "Cormorant Garamond/700/normal/1.2/0.05/caixa", texto: "Lora/400/normal/1.5/0.05/normal" },
      hierarquia: "Títulos 1.5x maiores que os textos.",
      justificativa: "Expressa sofisticação e informalidade.",
      aparencia_imagem: "Serifada elegante, contrastes finos.",
      contextos: ["Postagens digitais", "Menus"],
    },
    {
      nome: "Descontração Livre", personalidade: "amigável e acessível",
      titulo: "Playfair Display", texto: "Manrope",
      pesos: { titulo: "700", texto: "400" },
      sistema: { destaque: "Playfair Display/700/normal/1.2/normal", texto: "Manrope/400/normal/1.5/0.05/normal" },
      hierarquia: "Títulos 30% maiores.", justificativa: "Caráter acessível.",
      contextos: ["Redes sociais"],
    },
    {
      nome: "Sofisticação Casual", personalidade: "editorial casual",
      titulo: "DM Serif Display", texto: "Source Sans 3",
      pesos: { titulo: "400", texto: "400" },
      sistema: { destaque: "DM Serif Display/400/normal/1.2/normal" },
      hierarquia: "Escala editorial.", justificativa: "Sofisticação sem rigidez.",
    },
  ],
};

const CORES = {
  primaria: "#06776a", fundo_claro: "#f6f2ea", fundo_escuro: "#10312e", texto: "#212121",
};

const T: Record<string, string> = {
  typoRecommended: "recomendada", typoSelected: "em uso", typoUse: "Usar esta direção",
  typoSingle: "família única", typoProposal: "Proposta",
  typoFontLoading: "carregando…", typoFontFail: "fonte indisponível",
  typoDemoText: "Texto", typoWeight: "Peso", typoWeightText: "Peso do texto",
  typoSize: "Escala", typoTracking: "Tracking", typoLeading: "Entrelinhas",
  typoItalic: "Itálico", typoNoItalic: "sem itálico", typoAlign: "Alinhamento",
  typoBg: "Fundo", typoBgBoth: "Claro + escuro", fundoClaro: "Claro", fundoEscuro: "Escuro",
  typoRestore: "Restaurar", typoWeights: "pesos", typoSystem: "Sistema",
  typoAppearance: "Aparência", typoGenAlts: "Gerar alternativas", typoGenAltsCost: "2 créditos",
  typoDemoSub: "Sub.", typoDemoBody: "Corpo.", typoDemoMicro: "Micro.",
  typoDemoDisplay: "Display.", typoDemoCta: "Saiba mais",
  titlesLbl: "Títulos", textsLbl: "Textos",
};

async function render(fontes: Record<string, unknown> | null) {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { TypoStudio } = await import("@/components/social-typo");
  return renderToStaticMarkup(createElement(TypoStudio, {
    fontes, cores: CORES, marca: "Quiosque Dumare", busy: false, t: T,
    onSave: () => {}, onGenAlts: () => {},
  }));
}

describe("TypoStudio — renderização das propostas (fixture V9)", () => {
  it("renderiza os 3 cards de proposta com nomes e famílias reais", async () => {
    const html = await render(V9_FONTES as never);
    for (const nome of ["Classe e Modernidade", "Descontração Livre", "Sofisticação Casual"]) {
      expect(html).toContain(nome);
    }
    for (const fam of ["Cormorant Garamond", "Lora", "Playfair Display", "Manrope", "DM Serif Display", "Source Sans 3"]) {
      expect(html).toContain(fam);
    }
    // 3 cards × 2 tiles (claro+escuro) + lab (2 tiles) = 8 specimens
    expect(html.match(/so-tspec"/g)?.length).toBe(8);
    // badge da recomendada na proposta 2 (index 1) e selecionada
    expect(html).toContain("recomendada");
    expect(html).toContain("em uso");
    // previews usam as fontes reais via fontFamily
    expect(html).toContain('font-family:&quot;Cormorant Garamond&quot;');
    // linha de chamada comercial presente nos specimens (CTA do nicho:
    // "Quiosque" casa o dicionário gastronômico → "Conheça a casa")
    expect(html).toContain("Conheça a casa");
    // histórico exibido
    expect(html).toContain("geracao");
  });

  it("marca a proposta selecionada/recomendada corretamente", async () => {
    const html = await render({ ...V9_FONTES, selecionada: 0, recomendada: 2 } as never);
    // Cormorant (0) selecionada, DM Serif (2) recomendada
    const selCard = html.indexOf("Classe e Modernidade");
    const selBadge = html.indexOf("em uso", selCard);
    const nextCard = html.indexOf("Descontração Livre");
    expect(selBadge).toBeGreaterThan(selCard);
    expect(selBadge).toBeLessThan(nextCard);
  });

  it("kit legado sem propostas: laboratório funciona sem quebrar", async () => {
    const html = await render({
      titulo: "Montserrat", texto: "Inter",
      pesos: { titulo: "700", texto: "400" },
      justificativa: "Par clássico.", hierarquia: "Escala simples.",
    } as never);
    expect(html).toContain("Montserrat");
    expect(html).toContain("Inter");
    expect(html).toContain("Par clássico.");
    expect(html).toContain("so-tlab");
    expect(html.match(/so-tprop"/g)).toBeNull(); // sem cards de proposta
    // specimens do lab: claro + escuro
    expect(html.match(/so-tspec"/g)?.length).toBe(2);
  });

  it("kit sem fontes: renderiza vazio controlado, sem crash", async () => {
    const html = await render(null);
    expect(html).toContain("so-tlab");
  });
});
