import "server-only";

// Billing + orquestração dos jobs do Social Studio: reserva os créditos
// (mesma RPC da edge), cria a linha em social_jobs e dispara o runner
// detached — o usuário pode sair da tela sem perder a geração.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export class BillingError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export async function reserveCredits(
  admin: SupabaseClient,
  opts: { userId: string; action: string; businessRef: string; requestRef: string },
): Promise<{ cost: number }> {
  const inputHash = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(`${opts.action}:${opts.businessRef}:${opts.requestRef}`),
  ).then((b) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join(""));
  const { data, error } = await admin.rpc("reserve_credit_action", {
    p_user: opts.userId,
    p_action: opts.action,
    p_business_ref: opts.businessRef,
    p_service: "social",
    p_input_hash: inputHash,
    p_request_ref: opts.requestRef,
  });
  if (error) {
    const msg = error.message ?? "";
    if (/saldo|insufficient|Wallet/i.test(msg)) throw new BillingError(402, "Créditos insuficientes.");
    if (/pricing|configured|disabled|incompatible|scope/i.test(msg)) {
      throw new BillingError(409, "Funcionalidade indisponível no momento.");
    }
    throw new BillingError(400, "Não foi possível reservar os créditos.");
  }
  return { cost: Number((data as { cost?: number } | null)?.cost ?? 0) };
}

/** Cria o job e dispara o pipeline detached. Idempotência leve: não
 *  permite dois jobs 'running' do mesmo tipo pro mesmo workspace. */
export async function startJob(opts: {
  userId: string;
  workspaceId: string;
  tipo: "analyze" | "brandkit" | "posts" | "plan" | "arte" | "typo" | "color";
  input: Record<string, unknown>;
  requestRef: string;
  run: (jobId: string) => Promise<void>;
}): Promise<{ jobId: string } | { error: string; status: number }> {
  const admin = createSupabaseAdminClient();
  const { data: inflight } = await admin.from("social_jobs")
    .select("id").eq("workspace_id", opts.workspaceId)
    .eq("tipo", opts.tipo).eq("status", "running")
    .gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString())
    .limit(1);
  if (inflight?.length) {
    return { error: "Essa geração já está em andamento — aguarde terminar.", status: 409 };
  }
  const { data: job, error } = await admin.from("social_jobs").insert({
    user_id: opts.userId, workspace_id: opts.workspaceId, tipo: opts.tipo,
    status: "running", input: { ...opts.input, requestRef: opts.requestRef },
  }).select("id").single();
  if (error || !job) return { error: "Não foi possível iniciar a geração.", status: 500 };
  void opts.run(job.id).catch(async () => {
    await admin.from("social_jobs").update({ status: "error", erro: "Falha inesperada no processamento." })
      .eq("id", job.id).eq("status", "running");
    await admin.rpc("refund_credit_action", {
      p_user: opts.userId, p_request_ref: opts.requestRef,
    }).then(() => {}, () => {});
  });
  return { jobId: job.id };
}
