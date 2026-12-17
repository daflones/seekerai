import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// CRUD dos templates de notificação push (seção Follow-up & Push do
// admin). notification_templates só é acessível via service role.
const SEGMENTOS = ["todos", "inativos_7d", "inativos_15d", "inativos_30d", "sem_assinatura", "sem_sites"] as const;

const tplSchema = z.object({
  titulo: z.string().trim().min(2).max(120),
  corpo: z.string().trim().min(2).max(500),
  imagem_url: z.string().url().max(1000).nullable().optional(),
  link_url: z.string().trim().max(300).default("/app"),
  segmento: z.enum(SEGMENTOS).default("todos"),
  tipo: z.enum(["promo", "followup", "info"]).default("promo"),
  ativo: z.boolean().default(true),
});

async function requireAdmin(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) return null;
  const session = await verifiedSession();
  if (!session || session.profile?.role !== "admin") return null;
  const limit = await authRateLimit("admin-plan", session.user.id, request.headers);
  return limit.allowed ? session : null;
}

export async function GET(request: NextRequest) {
  const session = await requireAdmin(request);
  if (!session) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("notification_templates")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: "Falha ao carregar." }, { status: 500 });
  return NextResponse.json({ templates: data ?? [] });
}

export async function POST(request: NextRequest) {
  const session = await requireAdmin(request);
  if (!session) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const parsed = tplSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revise os campos." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("notification_templates")
    .insert({ ...parsed.data, imagem_url: parsed.data.imagem_url || null })
    .select("*").single();
  if (error) return NextResponse.json({ error: "Falha ao criar." }, { status: 500 });
  return NextResponse.json({ template: data });
}

export async function PATCH(request: NextRequest) {
  const session = await requireAdmin(request);
  if (!session) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const { id, ...rest } = (body ?? {}) as { id?: unknown };
  if (typeof id !== "number") return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  const parsed = tplSchema.partial().safeParse(rest);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revise os campos." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("notification_templates")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return NextResponse.json({ error: "Falha ao salvar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const session = await requireAdmin(request);
  if (!session) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isFinite(id)) return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  const admin = createSupabaseAdminClient();
  await admin.from("notification_templates").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
