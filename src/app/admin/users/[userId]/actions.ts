
"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type AccountActionState = {
  success?: string;
  error?: string;
};

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

async function verifyAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    throw new Error("Please sign in again.");
  }

  const claims = data.claims as {
    sub?: string;
    app_metadata?: { role?: string };
  };

  if (
    claims.sub !== ADMIN_USER_ID ||
    claims.app_metadata?.role !== "admin"
  ) {
    throw new Error("You are not authorized to perform this action.");
  }

  return supabase;
}

export async function suspendStudent(
  _previousState: AccountActionState,
  formData: FormData
): Promise<AccountActionState> {
  try {
    const userId = String(formData.get("userId") || "");
    const reason = String(formData.get("reason") || "").trim();

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
    ) {
      return { error: "Invalid student account." };
    }

    if (userId === ADMIN_USER_ID) {
      return { error: "You cannot suspend the admin account." };
    }

    if (!reason) {
      return { error: "Please provide a suspension reason." };
    }

    if (reason.length > 1000) {
      return { error: "The reason must be 1,000 characters or fewer." };
    }

    const supabase = await verifyAdmin();

    const { error } = await supabase.rpc("admin_suspend_user", {
      p_user_id: userId,
      p_reason: reason,
    });

    if (error) {
      console.error("Suspend student error:", error);
      return { error: "Unable to suspend this account. Please try again." };
    }

    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);

    return { success: "Student account suspended successfully." };
  } catch (error) {
    console.error("Suspend student action error:", error);
    return {
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}

export async function reactivateStudent(
  _previousState: AccountActionState,
  formData: FormData
): Promise<AccountActionState> {
  try {
    const userId = String(formData.get("userId") || "");

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)
    ) {
      return { error: "Invalid student account." };
    }

    if (userId === ADMIN_USER_ID) {
      return { error: "Invalid account." };
    }

    const supabase = await verifyAdmin();

    const { error } = await supabase.rpc("admin_reactivate_user", {
      p_user_id: userId,
    });

    if (error) {
      console.error("Reactivate student error:", error);
      return { error: "Unable to reactivate this account. Please try again." };
    }

    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);

    return { success: "Student account reactivated successfully." };
  } catch (error) {
    console.error("Reactivate student action error:", error);
    return {
      error: error instanceof Error ? error.message : "Something went wrong.",
    };
  }
}
