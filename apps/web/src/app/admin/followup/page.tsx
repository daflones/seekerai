import { requireSession } from "@/lib/auth/session";
import { AdminNotifications } from "@/components/admin-notifications";

export default async function AdminFollowupPage() {
  await requireSession("/admin/followup", { admin: true });
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">ENGAJAMENTO</span>
        <h1>Follow-up &amp; Push<span className="gradient-text">.</span></h1>
        <p className="page-sub">Pré-mensagens de promoção e reativação disparadas como notificação no dispositivo do usuário.</p>
      </div>
    </header>
    <AdminNotifications />
  </>;
}
