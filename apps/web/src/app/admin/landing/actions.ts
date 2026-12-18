"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireSession } from "@/lib/auth/session";

export async function saveLandingCounter(_: string, data: FormData) {
  const { supabase } = await requireSession("/admin/landing", { admin: true });
  const metric = data.get("metric");
  const value = data.get("value");
  if ((metric !== "sites" && metric !== "leads") || typeof value !== "string" || !/^\d{1,9}$/.test(value)) {
    return "Informe um inteiro de 0 a 999.999.999.";
  }
  const { error } = await supabase.rpc("set_landing_counter", { p_metric: metric, p_displayed: Number(value) });
  if (error) return "Não foi possível salvar o contador.";
  revalidateTag("landing");
  revalidatePath("/");
  revalidatePath("/admin/landing");
  return "Contador atualizado.";
}
