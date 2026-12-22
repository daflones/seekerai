// Onde a pessoa quer buscar: descobre o país de uma cidade digitada e monta
// a consulta do mapa na língua do lugar.
import { nicheNameIn } from "../catalog-i18n";
import type { Lang } from "../i18n/shared";
import { normText } from "./br-cities";
import { countryList } from "./countries";

/** Idioma da busca em cada país; os demais usam inglês. */
const COUNTRY_LANG: Record<string, Lang> = {
  BR: "pt", PT: "pt", AO: "pt", MZ: "pt", ES: "es", MX: "es", AR: "es", CL: "es", CO: "es", PE: "es", UY: "es",
  PY: "es", BO: "es", EC: "es", VE: "es", CR: "es", PA: "es", GT: "es", HN: "es", SV: "es", NI: "es",
  DO: "es", CU: "es", FR: "fr", BE: "fr", LU: "fr", SN: "fr", CI: "fr", DE: "de", AT: "de", CH: "de", IT: "it",
};
const PREPOSITION: Record<Lang, string> = { pt: "em", es: "en", fr: "à", de: "in", it: "a", en: "in" };

export function regionName(code: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang === "pt" ? "pt-BR" : lang], { type: "region" }).of(code) ?? code;
  } catch { return code; }
}

/** "Barbershops in Manchester, United Kingdom" */
export function placeQuery(canonicalNiche: string, region: string, city: string, hood = ""): string {
  const lang = COUNTRY_LANG[region] ?? "en";
  const place = [hood.trim(), city.trim(), regionName(region, lang)].filter(Boolean).join(", ");
  return `${nicheNameIn(canonicalNiche, lang)} ${PREPOSITION[lang]} ${place}`;
}

// A base mundial (GeoNames) traz o nome em inglês; estes são os nomes
// locais que a própria tela sugere.
const LOCAL_NAMES: Record<string, string> = {
  "new york": "US", nyc: "US", lisboa: "PT", munchen: "DE", koln: "DE", wien: "AT", genf: "CH", geneve: "CH",
  roma: "IT", milano: "IT", napoli: "IT", torino: "IT", firenze: "IT", venezia: "IT", genova: "IT", padova: "IT",
  "ciudad de mexico": "MX", cdmx: "MX", "frankfurt am main": "DE", frankfurt: "DE", bruxelles: "BE", brussel: "BE", antwerpen: "BE",
  praha: "CZ", warszawa: "PL", krakow: "PL", kobenhavn: "DK", goteborg: "SE", "den haag": "NL",
};
const COUNTRY_ALIASES: Record<string, string> = {
  uk: "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB", inglaterra: "GB", escocia: "GB",
  usa: "US", us: "US", eua: "US", uae: "AE", brasil: "BR", brazil: "BR",
};
const US_STATES = new Set(("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY "
  + "NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC").split(" "));

let worldCache: Promise<Map<string, string>> | null = null;
function worldCities(): Promise<Map<string, string>> {
  worldCache ??= import("./world-cities.json").then((m) => {
    const map = new Map<string, string>();
    for (const [code, names] of Object.entries((m.default ?? m) as Record<string, string>)) {
      for (const name of names.split("|")) map.set(name, code);
    }
    return map;
  }).catch((err: unknown) => { worldCache = null; throw err; });
  return worldCache;
}

/** País de uma cidade digitada livremente, ou null se não reconhecer.
 *  Nome repetido em vários países fica com a cidade mais populosa. */
export async function countryOfCity(text: string): Promise<string | null> {
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (US_STATES.has(last.toUpperCase())) return "US";
    const tail = normText(last);
    if (COUNTRY_ALIASES[tail]) return COUNTRY_ALIASES[tail];
    for (const lang of ["en", "pt", "es", "fr", "de", "it"]) {
      const hit = countryList(lang).find((c) => c.key === tail);
      if (hit) return hit.code;
    }
  }
  const world = await worldCities();
  // "Camden, London": o trecho mais à direita que for uma cidade decide.
  for (const part of parts.reverse()) {
    const key = normText(part);
    const code = LOCAL_NAMES[key] ?? world.get(key) ?? world.get(`${key} city`);
    if (code) return code;
  }
  return null;
}
