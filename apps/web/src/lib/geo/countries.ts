// Países para a busca "Fora do Brasil": código ISO-2 + centro geográfico
// (calculado dos contornos Natural Earth) e nome no idioma da pessoa.
import rows from "./countries.json";
import { normText } from "./br-cities";

export interface Country { code: string; name: string; nameEn: string; lat: number; lng: number; key: string }

const cache = new Map<string, Country[]>();

export function countryList(lang: string): Country[] {
  const hit = cache.get(lang);
  if (hit) return hit;
  let dn: Intl.DisplayNames | null = null;
  let en: Intl.DisplayNames | null = null;
  try {
    dn = new Intl.DisplayNames([lang === "pt" ? "pt-BR" : lang], { type: "region" });
    en = new Intl.DisplayNames(["en"], { type: "region" });
  } catch { /* navegador sem Intl.DisplayNames: cai no código */ }
  const list = (rows as [string, number, number][])
    .filter(([code]) => code !== "BR")
    .map(([code, lat, lng]) => {
      const name = dn?.of(code) ?? code;
      return { code, name, nameEn: en?.of(code) ?? name, lat, lng, key: normText(name) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  cache.set(lang, list);
  return list;
}

export function searchCountries(list: Country[], text: string, limit = 8): Country[] {
  const q = normText(text);
  if (!q) return list.slice(0, limit);
  return list
    .map((c) => ({ c, s: c.key.startsWith(q) ? 0 : c.key.includes(` ${q}`) ? 1 : c.key.includes(q) || normText(c.nameEn).startsWith(q) ? 2 : -1 }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.c.name.length - b.c.name.length)
    .slice(0, limit)
    .map((x) => x.c);
}
