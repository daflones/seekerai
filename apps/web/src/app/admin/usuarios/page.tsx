import { Banknote, Coins, Crown, Users } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadAdminUsers } from "@/lib/admin-users";
import { AdminUsers } from "@/components/admin-users";

export default async function AdminUsuariosPage() {
  await requireSession("/admin/usuarios", { admin: true });
  const [users, admin] = [await loadAdminUsers(), createSupabaseAdminClient()];
  const { data: plans } = await admin.from("plans")
    .select("slug,nome,creditos_mensais").eq("ativo", true).order("ordem");

  const assinantes = users.filter((u) => u.subStatus === "active").length;
  const saldoTotal = users.reduce((a, u) => a + u.saldo, 0);
  const fechado = users.reduce((a, u) => a + u.valorFechado, 0);

  const convPct = users.length ? Math.round((assinantes / users.length) * 100) : 0;
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">GESTÃO DE CONTAS</span>
        <h1>Usuários da plataforma<span className="gradient-text">.</span></h1>
        <p className="private-intro">
          Funil de leads, criações de IA e controles de plano e saldo por conta.
        </p>
      </div>
      <div className="adm-pagehead-side">
        <span className="adm-pill"><Users size={12} /> {users.length} contas</span>
        <span className="adm-pill adm-pill-ok"><Crown size={12} /> {assinantes} assinantes · {convPct}%</span>
        <span className="adm-pill"><Coins size={12} /> {saldoTotal} cr em circulação</span>
        <span className="adm-pill"><Banknote size={12} /> {fechado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} fechados</span>
      </div>
    </header>

    <AdminUsers users={users} plans={plans ?? []} />

    <p className="private-disclaimer">
      <Users size={13} /> Clique em um usuário para ver funil de leads, criações de IA e controles de plano e saldo.
    </p>
  </>;
}
