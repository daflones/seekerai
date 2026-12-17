import type { Metadata } from "next";
import { Globe } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AdminDomains } from "@/components/admin-domains";
import { domainAutomationReady } from "@/lib/domains/provision";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Domínios", robots: { index: false } };

export default async function AdminDominiosPage() {
  await requireSession("/admin/dominios", { admin: true });
  const admin = createSupabaseAdminClient();

  const [domainsRes, priceRes, authUsers] = await Promise.all([
    admin.from("domains")
      .select("id,user_id,site_slug,desired_host,host,status,price_cents,payment_id,activated_at,expires_at,created_at,cf_zone_id,cf_nameservers,setup_error,sites:site_slug(nome)")
      .order("created_at", { ascending: false }).limit(300),
    admin.from("app_settings").select("value").eq("key", "domain_price_cents").maybeSingle(),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const emailById = new Map((authUsers.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const paymentIds = (domainsRes.data ?? []).map((d) => d.payment_id).filter(Boolean) as string[];
  const { data: payments } = paymentIds.length > 0
    ? await admin.from("payments")
        .select("id,provider,method,amount_cents,status,created_at")
        .in("id", paymentIds)
    : { data: [] as { id: string; provider: string; method: string; amount_cents: number; status: string; created_at: string }[] };
  const paymentById = new Map((payments ?? []).map((p) => [p.id, p]));

  const rows = (domainsRes.data ?? []).map((d) => ({
    id: d.id,
    userEmail: emailById.get(d.user_id) ?? d.user_id.slice(0, 8),
    siteSlug: d.site_slug,
    siteNome: (d.sites as { nome?: string } | null)?.nome ?? d.site_slug,
    desiredHost: d.desired_host,
    host: d.host,
    status: d.status,
    priceCents: d.price_cents,
    expiresAt: d.expires_at,
    activatedAt: d.activated_at,
    createdAt: d.created_at,
    payment: d.payment_id ? paymentById.get(d.payment_id) ?? null : null,
    cfZoneId: d.cf_zone_id,
    cfNameservers: d.cf_nameservers,
    setupError: d.setup_error,
  }));

  const priceCents = Math.min(1_000_000, Math.max(500, Number(priceRes.data?.value ?? 6999) || 6999));
  const pendentes = rows.filter((r) => r.status === "pending_setup").length;
  const ativos = rows.filter((r) => r.status === "active").length;

  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">DOMÍNIOS CUSTOMIZADOS</span>
        <h1>Domínios próprios<span className="gradient-text">.</span></h1>
        <p className="private-intro">
          Pedidos, ativação via nameservers e configuração Cloudflare dos domínios vendidos.
        </p>
      </div>
      <div className="adm-pagehead-side">
        <span className="adm-pill"><Globe size={12} /> {rows.length} pedidos</span>
        <span className="adm-pill adm-pill-ok">{ativos} ativos</span>
        {pendentes > 0 && <span className="adm-pill adm-pill-warn">{pendentes} aguardando setup</span>}
      </div>
    </header>
    <AdminDomains rows={rows} priceCents={priceCents} automation={domainAutomationReady()} />
    <p className="private-disclaimer">
      <Globe size={13} /> Registre no registro.br e delegue os nameservers — a ativação
      acontece sozinha quando a delegação propagar.
    </p>
  </>;
}
