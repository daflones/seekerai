import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { siteEditorAllowed } from "@/lib/site-editor";
import { userPlanSlug } from "@/lib/plans/capabilities";

// Editor visual de apps do estúdio: GET devolve o HTML do projeto,
// POST grava em studio_projects.html — e, se o app já está publicado,
// espelha no sites.config.html pra edição valer no ar na hora.
const saveSchema = z.object({ doc: z.string().min(50).max(2_000_000) });

async function gate(session: { supabase: Parameters<typeof userPlanSlug>[0]; user: { id: string; email?: string | null }; profile: { role?: string } | null }) {
  const planSlug = await userPlanSlug(session.supabase, session.user.id);
  return siteEditorAllowed(session.user.email, session.profile?.role === "admin", planSlug);
}

async function loadProject(id: string, session: { supabase: ReturnType<typeof createSupabaseAdminClient>; user: { id: string }; profile: { role?: string } | null }) {
  const q = session.supabase.from("studio_projects")
    .select("id,nome,target,html,status,site_slug")
    .eq("id", id);
  // RLS já limita ao dono; admin carrega qualquer projeto via service role.
  if (session.profile?.role === "admin") {
    const admin = createSupabaseAdminClient();
    const { data } = await admin.from("studio_projects")
      .select("id,nome,target,html,status,site_slug").eq("id", id).maybeSingle();
    return data;
  }
  const { data } = await q.maybeSingle();
  return data;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  if (!(await gate(session))) {
    return NextResponse.json({ error: "O editor visual está nos planos Pro e King." }, { status: 403 });
  }
  const project = await loadProject(id, session);
  if (!project || !project.html) {
    return NextResponse.json({ error: "App não encontrado." }, { status: 404 });
  }
  return NextResponse.json({
    doc: project.html, nome: project.nome,
    siteSlug: project.site_slug, target: project.target,
    edited: false, canRestore: false,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  if (!(await gate(session))) {
    return NextResponse.json({ error: "O editor visual está nos planos Pro e King." }, { status: 403 });
  }

  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Documento inválido." }, { status: 400 });

  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de tentar novamente." }, { status: 429 });
  }

  const project = await loadProject(id, session);
  if (!project) return NextResponse.json({ error: "App não encontrado." }, { status: 404 });

  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const { error } = await admin.from("studio_projects")
    .update({ html: parsed.data.doc, updated_at: now })
    .eq("id", project.id);
  if (error) return NextResponse.json({ error: "Falha ao salvar." }, { status: 500 });

  // App já publicado: espelha a edição no site em /site/<slug>.
  if (project.site_slug) {
    const { data: site } = await admin.from("sites").select("config").eq("slug", project.site_slug).maybeSingle();
    if (site?.config) {
      await admin.from("sites")
        .update({ config: { ...(site.config as Record<string, unknown>), html: parsed.data.doc, editedAt: now }, updated_at: now })
        .eq("slug", project.site_slug);
    }
  }
  return NextResponse.json({ ok: true, canRestore: false });
}

export async function DELETE() {
  // Apps não têm "original" separado — o HTML do projeto já é a base.
  return NextResponse.json({ error: "Nada pra restaurar." }, { status: 400 });
}
