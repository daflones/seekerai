import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

async function fetchJson(url: string, init?: RequestInit, ms = 8000) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, headers: { "User-Agent": "seekerai-contract/1.0", ...(init?.headers ?? {}) } });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(to); }
}

function fmtEndereco(b: Record<string, unknown>) {
  const parts = [b.logradouro, b.numero, b.complemento, b.bairro, b.municipio, b.uf, b.cep]
    .filter((x) => typeof x === "string" && x.trim());
  return parts.join(", ").replace(/\s+/g, " ").trim();
}

/**
 * Lookup de CNPJ pra montar a parte contratante.
 *  ?doc=14digitos → dados cadastrais (BrasilAPI, fallback cnpj.ws público)
 *  ?q=nome[&cidade=] → candidatos por razão social/nome fantasia
 *    (Casa dos Dados — dataset público da Receita; pode falhar → 204 e a
 *    UI deixa a pessoa digitar o CNPJ na mão).
 */
export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const p = new URL(request.url).searchParams;
  const doc = (p.get("doc") ?? "").replace(/\D/g, "").slice(0, 14);
  const q = (p.get("q") ?? "").trim().slice(0, 80);
  const cidade = (p.get("cidade") ?? "").trim().slice(0, 60);

  if (doc.length === 14) {
    const b = await fetchJson(`https://brasilapi.com.br/api/cnpj/v1/${doc}`);
    if (b && typeof b === "object" && !("message" in (b as object))) {
      const d = b as Record<string, unknown>;
      return NextResponse.json({ ok: true, cnpj: doc,
        razao_social: d.razao_social ?? null,
        nome_fantasia: d.nome_fantasia ?? null,
        endereco: fmtEndereco(d), cidade: d.municipio ?? null, uf: d.uf ?? null });
    }
    const w = await fetchJson(`https://publica.cnpj.ws/cnpj/${doc}`);
    const est = w?.estabelecimento;
    if (est) {
      return NextResponse.json({ ok: true, cnpj: doc,
        razao_social: w.razao_social ?? null,
        nome_fantasia: est.nome_fantasia ?? null,
        endereco: [est.tipo_logradouro, est.logradouro, est.numero, est.complemento, est.bairro, est.cidade?.nome, est.estado?.sigla, est.cep]
          .filter((x: unknown) => typeof x === "string" && x.trim()).join(" "),
        cidade: est.cidade?.nome ?? null, uf: est.estado?.sigla ?? null });
    }
    return NextResponse.json({ error: "CNPJ não encontrado." }, { status: 404 });
  }

  if (q.length >= 3) {
    const termo = cidade ? `${q} ${cidade}` : q;
    const r = await fetchJson("https://api.casadosdados.com.br/v2/public/cnpj/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: { termo: [termo], ativo: true }, page: 1 }),
    });
    const arr = r?.data?.cnpj;
    if (Array.isArray(arr) && arr.length) {
      return NextResponse.json({ ok: true, resultados: arr.slice(0, 6).map((e: Record<string, unknown>) => ({
        cnpj: String(e.cnpj ?? ""),
        razao_social: e.razao_social ?? null,
        nome_fantasia: (e.estabelecimento as Record<string, unknown> | undefined)?.nome_fantasia ?? null,
        cidade: (e.estabelecimento as Record<string, unknown> | undefined)?.cidade
          ? String((e.estabelecimento as Record<string, unknown>).cidade) : null,
        uf: (e.estabelecimento as Record<string, unknown> | undefined)?.uf ?? null,
      })) });
    }
    return NextResponse.json({ error: "Nenhum CNPJ encontrado para esse nome." }, { status: 404 });
  }

  return NextResponse.json({ error: "Informe doc (CNPJ) ou q (nome)." }, { status: 400 });
}
