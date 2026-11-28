import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { siteEditorAllowed } from "@/lib/site-editor";
import { userPlanSlug } from "@/lib/plans/capabilities";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getLocale } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { SiteEditor } from "@/components/site-editor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Editor de app", robots: { index: false } };

// Editor visual de apps do estúdio — mesmo canvas GrapesJS do editor de
// sites; salva em studio_projects.html via /api/apps/[id]/edit.
export default async function EditAppPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [session, loc] = await Promise.all([
    requireSession(`/app/apps/${id}/editar`), getLocale(),
  ]);
  const t = getMessages(loc.lang).siteEdit;

  const planSlug = await userPlanSlug(session.supabase, session.user.id);
  if (!siteEditorAllowed(session.user.email, session.profile.role === "admin", planSlug)) {
    return <div className="site-soon">
      <span className="site-soon-badge"><Sparkles size={13} />{t.soon}</span>
      <h1>{t.title}</h1>
      <p>{t.soonText}</p>
      <Link href="/app/planos" className="button button-primary">{t.plansB}</Link>
      <Link href="/app" className="text-link"><ArrowLeft size={14} />{t.back}</Link>
    </div>;
  }

  // Dono (RLS) ou admin vê o projeto.
  const client = session.profile.role === "admin" ? createSupabaseAdminClient() : session.supabase;
  const { data: project } = await client.from("studio_projects")
    .select("id,nome,target,site_slug,html,status").eq("id", id).maybeSingle();
  if (!project || !project.html) notFound();

  return <SiteEditor
    slug={id}
    nome={project.nome ?? "App"}
    lang={loc.lang}
    t={t}
    loc={loc}
    apiPath={`/api/apps/${id}/edit`}
    backHref="/app/criar?tab=editor"
    siteHref={project.site_slug ? `/site/${project.site_slug}` : null}
    initialDevice={project.target === "mobile" ? "Mobile" : "Desktop"}
  />;
}
