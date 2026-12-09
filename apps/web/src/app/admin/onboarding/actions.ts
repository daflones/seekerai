"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { flowKeys } from "@/lib/onboarding-settings";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function saveFlow(_: string, data: FormData) {
  const { user } = await requireSession("/admin/onboarding", { admin: true });
  const updated_at = new Date().toISOString();
  const { error } = await createSupabaseAdminClient().from("app_settings").upsert(
    flowKeys.map(key => ({ key, value: data.get(key) === "on", updated_by: user.id, updated_at })),
    { onConflict: "key" },
  );
  if (error) return "Não foi possível salvar. Tente novamente.";
  revalidatePath("/admin/onboarding");
  return "Preferências salvas.";
}
