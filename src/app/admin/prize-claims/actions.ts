
"use server";

import { createClient } from "@/lib/supabase/server";

type ClaimStatus =
  | "under_review"
  | "approved"
  | "paid"
  | "rejected";

export async function updatePrizeClaimAction(
  claimId: string,
  newStatus: ClaimStatus,
  adminNote: string,
  paymentReference: string
) {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  const claims = authData?.claims;

  if (
    authError ||
    claims?.sub !== "a92e862a-b7f3-46ec-921d-6bba60b7d5f3" ||
    claims?.app_metadata?.role !== "admin"
  ) {
    return {
      success: false,
      message: "Admin access required.",
    };
  }

  if (!claimId) {
    return {
      success: false,
      message: "Invalid claim.",
    };
  }

  if (newStatus === "paid" && !paymentReference.trim()) {
    return {
      success: false,
      message: "Enter the payment reference first.",
    };
  }

  const { data, error } = await supabase.rpc(
    "admin_update_weekly_prize_claim",
    {
      p_claim_id: claimId,
      p_new_status: newStatus,
      p_admin_note: adminNote.trim() || null,
      p_payment_reference:
        paymentReference.trim() || null,
    }
  );

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  return {
    success: true,
    message: "Prize claim updated successfully.",
    data,
  };
}
