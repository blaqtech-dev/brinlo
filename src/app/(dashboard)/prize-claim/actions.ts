
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

const ADMIN_USER_ID =
  "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export async function submitPrizeClaimAction(
  claimId: string,
  bankName: string,
  accountName: string,
  accountNumber: string
) {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  const userId = authData?.claims?.sub;

  if (authError || !userId) {
    return {
      success: false,
      message: "Please log in again to submit your claim.",
    };
  }

    let accountStatus;

  try {
    accountStatus = await getAccountStatus(userId);
  } catch {
    return {
      success: false,
      message: "Unable to verify your account status. Please try again.",
    };
  }

  if (accountStatus === "suspended") {
    return {
      success: false,
      message: "Your account is suspended. You cannot submit a prize claim.",
    };
  }

  if (userId === ADMIN_USER_ID) {
    return {
      success: false,
      message: "Administrator accounts cannot submit winner claims.",
    };
  }

  if (
    !claimId ||
    !bankName.trim() ||
    !accountName.trim() ||
    !/^\d{10}$/.test(accountNumber)
  ) {
    return {
      success: false,
      message: "Please enter valid bank details.",
    };
  }

  const { data, error } = await supabase.rpc(
    "submit_weekly_prize_claim",
    {
      p_claim_id: claimId,
      p_bank_name: bankName.trim(),
      p_account_name: accountName.trim(),
      p_account_number: accountNumber,
    }
  );

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  const result = data as {
    success?: boolean;
    reason?: string;
  } | null;

  if (!result?.success) {
    return {
      success: false,
      message:
        result?.reason === "claim_expired"
          ? "The claim submission deadline has passed."
          : "Your claim could not be submitted.",
    };
  }

  revalidatePath("/prize-claim");
  revalidatePath("/admin/prize-claims");

  return {
    success: true,
    message: "Your prize claim has been submitted successfully.",
  };
}
