import "server-only";

import { createClient } from "@/lib/supabase/server";

export type AccountStatus = "active" | "suspended";

export async function getAccountStatus(
  userId: string
): Promise<AccountStatus> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("user_account_status")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error("Unable to verify account status.");
  }

  // Existing accounts without a status record remain active.
  if (!data) {
    return "active";
  }

  if (data.status === "active" || data.status === "suspended") {
    return data.status;
  }

  throw new Error("Invalid account status.");
}