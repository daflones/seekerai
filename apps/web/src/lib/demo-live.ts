import "server-only";
import { createHash } from "node:crypto";
import { supabasePublicConfig } from "./auth/config";
import { genServiceUrl } from "./gen-service";
import { placeQuery } from "./geo/search-place";

// Busca real da demonstração pública (fora do Brasil). O gen-service e a
// edge places-search têm um modo demo sem usuário nem cobrança, liberado
// por um header derivado da service key.

export interface LiveDemoPlace {
  id: string | null;
  nome: string | null; cidade: string | null; bairro: string | null; uf: string | null;
  categoria: string | null; avaliacao: number | null; totalAvaliacoes: number | null;
  site: string | null; telefone: string | null; whatsapp: boolean | null;
  instagram: string | null; imagem: string | null; siteCheck?: { estado?: string } | null;
}

const MAX = 9;
// Por serviço: se o gen-service demorar, ainda sobra tempo pra edge antes do
// limite de 100s do Cloudflare.
const TIMEOUT_MS = 40_000;
const CACHE_MS = 6 * 60 * 60_000;
const cache = new Map<string, { at: number; places: LiveDemoPlace[] }>();

const str = (v: unknown): string | null => typeof v === "string" && v.trim() ? v.trim() : null;
const num = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) ? v : null;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cidade do card: a buscada, se o endereço confirma; senão nada — nunca
 *  afirmar que um negócio da cidade vizinha fica na cidade pedida. */
export function cityFromAddress(address: string | null, city: string): string | null {
  const wanted = city.split(",")[0].trim();
  if (!wanted || !address) return null;
  return fold(address).includes(fold(wanted)) ? wanted : null;
}

export function toDemoPlace(raw: unknown, city: string): LiveDemoPlace | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const nome = str(p.nome);
  if (!nome) return null;
  const check = p.siteCheck as { estado?: unknown } | null | undefined;
  return {
    id: str(p.id), nome,
    cidade: str(p.cidade) ?? cityFromAddress(str(p.endereco), city),
    // Bairro e UF são lidos no formato de endereço do Brasil; lá fora sairia
    // um pedaço qualquer do endereço ("Inside - Spaces, Peter House").
    bairro: null, uf: null,
    // O provedor responde a categoria em português; a tela usa o nicho no
    // idioma do visitante quando ela vem vazia.
    categoria: null,
    avaliacao: num(p.avaliacao), totalAvaliacoes: num(p.totalAvaliacoes),
    site: str(p.site), telefone: str(p.telefone),
    whatsapp: typeof p.whatsapp === "boolean" ? p.whatsapp : null,
    instagram: str(p.instagram), imagem: str(p.imagem),
    siteCheck: typeof check?.estado === "string" ? { estado: check.estado } : null,
  };
}

export async function liveDemoSearch({ niche, city, region }: {
  niche: string; city: string; region: string;
}): Promise<LiveDemoPlace[]> {
  const query = placeQuery(niche, region, city);
  const key = `${region}|${fold(query)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.places.map((p) => ({ ...p }));

  const config = supabasePublicConfig();
  // Os dois serviços podem ter chaves de servidor diferentes (service role ou
  // secret key): tenta a outra quando o modo demo não é reconhecido (401).
  const secrets = [...new Set([process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(), process.env.SUPABASE_SECRET_KEY?.trim()])]
    .filter((v): v is string => Boolean(v));
  if (!config || !secrets.length) throw new Error("busca de demonstração sem configuração");
  const demoToken = (secret: string) =>
    createHash("sha256").update(`seeker-demo:${secret}`).digest("hex").slice(0, 32);
  const gen = genServiceUrl();
  const urls = [...(gen ? [`${gen}/places-search`] : []), `${config.url}/functions/v1/places-search`];

  const ask = (url: string, secret: string) => fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", apikey: config.key,
      Authorization: `Bearer ${config.key}`, "x-seeker-demo": demoToken(secret),
    },
    body: JSON.stringify({ query, regionCode: region }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let lastError = "sem resposta";
  for (const url of urls) {
    try {
      let res = await ask(url, secrets[0]);
      if (res.status === 401 && secrets[1]) res = await ask(url, secrets[1]);
      const data = await res.json().catch(() => null) as { resultados?: unknown } | null;
      if (res.ok && Array.isArray(data?.resultados)) {
        const places = data.resultados.map((p) => toDemoPlace(p, city))
          .filter((p): p is LiveDemoPlace => p !== null).slice(0, MAX);
        if (cache.size > 500) cache.clear();
        if (places.length) cache.set(key, { at: Date.now(), places });
        return places.map((p) => ({ ...p }));
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastError);
}
