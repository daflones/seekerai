import { NextResponse } from "next/server";
import { verifiedSession } from "@/lib/auth/session";

// Lista o que a pessoa já criou no SeekerAi pra importar como trabalhos
// do portfólio: sites publicados (studio_projects) e artes do social
// (social_posts com imagens).
export interface WorkSite { id: string; nome: string; url: string; createdAt: string }
export interface WorkArt { id: string; url: string; legenda: string; createdAt: string }

interface ProjectRow { id: string; nome: string | null; site_slug: string | null; created_at: string }
interface PostRow { id: string; images: unknown; conceito: string | null; caption: string | null; created_at: string }

export async function GET() {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });

  const [sitesRes, postsRes] = await Promise.all([
    session.supabase.from("studio_projects")
      .select("id,nome,site_slug,created_at")
      .eq("user_id", session.user.id)
      .eq("status", "done")
      .not("site_slug", "is", null)
      .order("created_at", { ascending: false })
      .limit(24),
    session.supabase.from("social_posts")
      .select("id,images,conceito,caption,created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const sites: WorkSite[] = ((sitesRes.data ?? []) as ProjectRow[])
    .filter((p) => p.site_slug)
    .map((p) => ({
      id: p.id,
      nome: p.nome ?? "Site",
      url: `/site/${p.site_slug}`,
      createdAt: p.created_at,
    }));

  const arts: WorkArt[] = ((postsRes.data ?? []) as PostRow[])
    .flatMap((p) => {
      const imgs = Array.isArray(p.images) ? p.images.filter((u): u is string => typeof u === "string") : [];
      const legenda = (p.conceito ?? p.caption ?? "").trim().slice(0, 140);
      return imgs.slice(0, 3).map((url, i) => ({
        id: `${p.id}:${i}`,
        url,
        legenda,
        createdAt: p.created_at,
      }));
    })
    .slice(0, 36);

  return NextResponse.json({ sites, arts }, { headers: { "Cache-Control": "no-store" } });
}
