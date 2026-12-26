
"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export async function saveGeneralSettings(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) redirect("/login");

  const claims = data.claims as {
    sub?: string;
    app_metadata?: { role?: string };
  };

  if (
    claims.sub !== ADMIN_USER_ID ||
    claims.app_metadata?.role !== "admin"
  ) {
    redirect("/dashboard");
  }

  const platformName = String(
    formData.get("platform_name") ?? ""
  ).trim();

  const platformDescription = String(
    formData.get("platform_description") ?? ""
  ).trim();

  const maintenanceMode =
    formData.get("maintenance_mode") === "on";

  const maintenanceMessage = String(
    formData.get("maintenance_message") ?? ""
  ).trim();

  const registrationEnabled =
    formData.get("registration_enabled") === "on";

  const announcementEnabled =
    formData.get("announcement_enabled") === "on";

  const announcementTitle = String(
    formData.get("announcement_title") ?? ""
  ).trim();

  const announcementMessage = String(
    formData.get("announcement_message") ?? ""
  ).trim();

  const announcementType = String(
    formData.get("announcement_type") ?? "info"
  );

  if (!platformName || platformName.length > 80) {
    throw new Error("Platform name must be between 1 and 80 characters.");
  }

  if (!platformDescription || platformDescription.length > 300) {
    throw new Error("Platform description must be between 1 and 300 characters.");
  }

  if (!maintenanceMessage || maintenanceMessage.length > 500) {
    throw new Error("Maintenance message must be between 1 and 500 characters.");
  }

  if (
    announcementTitle.length > 120 ||
    announcementMessage.length > 1000
  ) {
    throw new Error("Announcement content is too long.");
  }

  if (
    announcementEnabled &&
    (!announcementTitle || !announcementMessage)
  ) {
    throw new Error(
      "Add an announcement title and message before enabling it."
    );
  }

  if (!["info", "success", "warning"].includes(announcementType)) {
    throw new Error("Invalid announcement type.");
  }

  const admin = createAdminClient();

  const { error: updateError } = await admin
    .from("platform_settings")
    .update({
      platform_name: platformName,
      platform_description: platformDescription,
      maintenance_mode: maintenanceMode,
      maintenance_message: maintenanceMessage,
      registration_enabled: registrationEnabled,
      announcement_enabled: announcementEnabled,
      announcement_title: announcementTitle || null,
      announcement_message: announcementMessage || null,
      announcement_type: announcementType,
      updated_at: new Date().toISOString(),
      updated_by: claims.sub,
    })
    .eq("id", "00000000-0000-0000-0000-000000000001");

  if (updateError) {
    throw new Error("Unable to save platform settings.");
  }

  revalidatePath("/admin/settings");
  revalidatePath("/");

  redirect("/admin/settings?saved=1");
}
