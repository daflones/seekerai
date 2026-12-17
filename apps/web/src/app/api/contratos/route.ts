import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

const itemSchema = z.object({
  nome: z.string().trim().min(2).max(160),
  descricao: z.string().trim().max(400).optional(),
  valor: z.number().min(0).max(9999999),
  qtd: z.number().int().min(1).max(999).default(1),
  // Em contrato recorrente: true = cobrado todo mês, false = cobrado uma vez.
  recorrente: z.boolean().default(true),
});

const createSchema = z.object({
  lead_id: z.string().uuid().nullable().optional(),
  contratante: z.object({
    nome: z.string().trim().min(2).max(160),
    documento: z.string().trim().max(20).optional(),
    endereco: z.string().trim().max(300).optional(),
    cidade: z.string().trim().max(80).optional(),
    uf: z.string().trim().max(4).optional(),
  }),
  modelo: z.enum(["avulso", "recorrente"]),
  itens: z.array(itemSchema).min(1).max(30),
  recorrencia_meses: z.number().int().min(1).max(120).optional(),
  dia_vencimento: z.number().int().min(1).max(28).optional(),
  inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  foro: z.string().trim().max(80).optional(),
  observacoes: z.string().trim().max(2000).optional(),
});

async function guard(request: NextRequest) {
  // Origin só é exigida em mutações — GET same-origin não envia o header.
  if (request.method !== "GET" && !allowedOrigin(request.headers.get("origin"))) {
    return { error: NextResponse.json({ error: "Origem não permitida." }, { status: 403 }) };
  }
  const session = await verifiedSession();
  if (!session) return { error: NextResponse.json({ error: "Entre novamente." }, { status: 401 }) };
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return { error: NextResponse.json({ error: "Aguarde um instante." }, { status: 429 }) };
  return { session };
}

/** Lista contratos do usuário + defaults do perfil (doc, serviços). */
export async function GET(request: NextRequest) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const s = ctx.session!;
  const [{ data: rows }, { data: prof }] = await Promise.all([
    s.supabase.from("contratos")
      .select("id,numero,lead_id,modelo,contratante,valor_total,moeda,status,share_token,created_at,assinatura_em,contratante_assinatura_em")
      .eq("user_id", s.user.id).order("created_at", { ascending: false }).limit(100),
    s.supabase.from("profiles").select("nome,documento,razao_social,servicos").eq("id", s.user.id).single(),
  ]);
  return NextResponse.json({ contratos: rows ?? [], perfil: prof ?? null });
}

/** Cria contrato — prestador sai do perfil, total calculado no server. */
export async function POST(request: NextRequest) {
  const ctx = await guard(request);
  if (ctx.error) return ctx.error;
  const s = ctx.session!;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  }
  const d = parsed.data;
  if (d.modelo === "recorrente" && !d.recorrencia_meses) {
    return NextResponse.json({ error: "Informe a duração em meses." }, { status: 400 });
  }
  const { data: prof } = await s.supabase.from("profiles")
    .select("nome,documento,razao_social").eq("id", s.user.id).single();

  // Recorrente misto: itens com recorrente=true entram na mensalidade,
  // recorrente=false são cobrados uma única vez. valor_total guarda o
  // valor MENSAL quando recorrente (o avulso sai dos itens na hora de
  // renderizar); em contrato avulso é o total geral como antes.
  const mensal = d.itens.filter((i) => i.recorrente).reduce((acc, i) => acc + i.valor * i.qtd, 0);
  const unico = d.itens.filter((i) => !i.recorrente).reduce((acc, i) => acc + i.valor * i.qtd, 0);
  const total = d.modelo === "recorrente" ? mensal : mensal + unico;
  if (!(total > 0)) return NextResponse.json({ error: "Informe o valor dos serviços." }, { status: 400 });
  if (d.modelo === "recorrente" && mensal <= 0) {
    return NextResponse.json({ error: "Marque ao menos um item como mensal." }, { status: 400 });
  }

  // Fim: explícito ou inicio + meses (recorrente). Avulso pode ficar sem fim.
  let fim = d.fim ?? null;
  if (d.modelo === "recorrente" && !fim && d.recorrencia_meses) {
    const dt = new Date(`${d.inicio}T00:00:00Z`);
    dt.setUTCMonth(dt.getUTCMonth() + d.recorrencia_meses);
    dt.setUTCDate(dt.getUTCDate() - 1);
    fim = dt.toISOString().slice(0, 10);
  }

  // Número amigável: CTR-<ano>-<seq por usuário>.
  const { count } = await s.supabase.from("contratos")
    .select("id", { count: "exact", head: true }).eq("user_id", s.user.id);
  const numero = `CTR-${new Date().getFullYear()}-${String((count ?? 0) + 1).padStart(3, "0")}`;

  const { data: row, error } = await s.supabase.from("contratos").insert({
    user_id: s.user.id,
    lead_id: d.lead_id ?? null,
    numero,
    modelo: d.modelo,
    contratada: { nome: prof?.nome ?? "", razao_social: prof?.razao_social ?? null, documento: prof?.documento ?? null },
    contratante: d.contratante,
    itens: d.itens,
    valor_total: total,
    moeda: "BRL",
    recorrencia_meses: d.modelo === "recorrente" ? d.recorrencia_meses ?? null : null,
    dia_vencimento: d.modelo === "recorrente" ? d.dia_vencimento ?? 10 : null,
    inicio: d.inicio,
    fim,
    foro: d.foro ?? null,
    observacoes: d.observacoes ?? null,
  }).select("id,numero,share_token,valor_total,status,created_at").single();

  if (error) return NextResponse.json({ error: "Não foi possível criar o contrato." }, { status: 400 });
  return NextResponse.json({ ok: true, contrato: row });
}
