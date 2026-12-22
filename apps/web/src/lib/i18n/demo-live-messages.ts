import type { Lang } from "./shared";

/** Textos da demonstração para buscas fora do Brasil. */
export interface DemoLiveMessages {
  sampleTag: string; sampleBar: string; sampleDialog: string;
  country: string; countrySearch: string; hasSite: string;
}

export const demoLiveMessages: Record<Lang, DemoLiveMessages> = {
  pt: {
    sampleTag: "Exemplos ilustrativos", sampleBar: "Empresas de exemplo. Busque uma cidade para ver as reais.",
    sampleDialog: "Esta é uma empresa fictícia, só para mostrar como o resultado aparece. Faça uma busca para ver empresas reais.",
    country: "País", countrySearch: "Buscar país", hasSite: "Tem site",
  },
  en: {
    sampleTag: "Illustrative examples", sampleBar: "Example businesses. Search a city to see real ones.",
    sampleDialog: "This is a fictional business that shows what a result looks like. Run a search to see real businesses.",
    country: "Country", countrySearch: "Search country", hasSite: "Has a website",
  },
  es: {
    sampleTag: "Ejemplos ilustrativos", sampleBar: "Negocios de ejemplo. Busca una ciudad para ver los reales.",
    sampleDialog: "Este es un negocio ficticio que muestra cómo se ve un resultado. Haz una búsqueda para ver negocios reales.",
    country: "País", countrySearch: "Buscar país", hasSite: "Tiene sitio web",
  },
  fr: {
    sampleTag: "Exemples illustratifs", sampleBar: "Entreprises d'exemple. Cherchez une ville pour voir les vraies.",
    sampleDialog: "Cette entreprise est fictive et montre à quoi ressemble un résultat. Lancez une recherche pour voir de vraies entreprises.",
    country: "Pays", countrySearch: "Chercher un pays", hasSite: "A un site web",
  },
  de: {
    sampleTag: "Beispielhafte Ergebnisse", sampleBar: "Beispielbetriebe. Suche eine Stadt, um echte zu sehen.",
    sampleDialog: "Dieser Betrieb ist fiktiv und zeigt, wie ein Ergebnis aussieht. Starte eine Suche, um echte Betriebe zu sehen.",
    country: "Land", countrySearch: "Land suchen", hasSite: "Hat eine Website",
  },
  it: {
    sampleTag: "Esempi illustrativi", sampleBar: "Attività di esempio. Cerca una città per vedere quelle reali.",
    sampleDialog: "Questa è un'attività fittizia che mostra come appare un risultato. Fai una ricerca per vedere attività reali.",
    country: "Paese", countrySearch: "Cerca paese", hasSite: "Ha un sito web",
  },
};
