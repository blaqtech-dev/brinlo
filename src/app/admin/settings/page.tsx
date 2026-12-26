
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ArrowLeft,
  ShieldCheck,
  Settings,
  Wrench,
  UserPlus,
  Megaphone,
  Save,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveGeneralSettings } from "./actions";

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm text-gray-500">Loading platform settings...</p>
        </div>
      }
    >
      <AdminSettingsContent />
    </Suspense>
  );
}

async function AdminSettingsContent() {
  await connection();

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

  const admin = createAdminClient();

  const { data: settings, error: settingsError } = await admin
    .from("platform_settings")
    .select("*")
    .eq("id", "00000000-0000-0000-0000-000000000001")
    .single();

  if (settingsError || !settings) {
    throw new Error("Unable to load platform settings.");
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC]">
      <header className="flex h-[72px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <a
            href="/admin"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 transition hover:bg-gray-50"
          >
            <ArrowLeft size={18} />
          </a>
          <div>
            <h1 className="font-bold text-gray-900">Platform Settings</h1>
            <p className="text-xs text-gray-400">BRINLO Administration</p>
          </div>
        </div>

        <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          <ShieldCheck size={14} />
          Admin access
        </span>
      </header>

      <div className="mx-auto max-w-4xl px-5 py-9 sm:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-gray-900">
            General Settings
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Manage basic information and control how BRINLO operates.
          </p>
        </div>

        <form action={saveGeneralSettings} className="space-y-6">
          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
                <Settings size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Platform Information</h3>
                <p className="text-xs text-gray-500">
                  Basic information about your platform.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="platform_name" className="mb-2 block text-sm font-medium text-gray-700">
                  Platform name
                </label>
                <input
                  id="platform_name"
                  name="platform_name"
                  defaultValue={settings.platform_name}
                  maxLength={80}
                  required
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
                />
              </div>

              <div>
                <label htmlFor="platform_description" className="mb-2 block text-sm font-medium text-gray-700">
                  Platform description
                </label>
                <textarea
                  id="platform_description"
                  name="platform_description"
                  defaultValue={settings.platform_description}
                  maxLength={300}
                  rows={3}
                  required
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Wrench size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Maintenance Mode</h3>
                <p className="text-xs text-gray-500">
                  Configure platform maintenance.
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-gray-800">
                  Enable maintenance mode
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  This setting will be connected to platform access controls.
                </p>
              </div>
              <input
                type="checkbox"
                name="maintenance_mode"
                defaultChecked={settings.maintenance_mode}
                className="mt-1 h-5 w-5 accent-[#302B85]"
              />
            </label>

            <div className="mt-5">
              <label htmlFor="maintenance_message" className="mb-2 block text-sm font-medium text-gray-700">
                Maintenance message
              </label>
              <textarea
                id="maintenance_message"
                name="maintenance_message"
                defaultValue={settings.maintenance_message}
                maxLength={500}
                rows={3}
                required
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <UserPlus size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Student Registration</h3>
                <p className="text-xs text-gray-500">
                  Control new student registrations.
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-gray-800">
                  Allow new registrations
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Disable this when you want to temporarily stop new accounts.
                </p>
              </div>
              <input
                type="checkbox"
                name="registration_enabled"
                defaultChecked={settings.registration_enabled}
                className="mt-1 h-5 w-5 accent-[#302B85]"
              />
            </label>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-6">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                <Megaphone size={20} />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Platform Announcement</h3>
                <p className="text-xs text-gray-500">
                  Prepare an announcement for students.
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-gray-800">
                  Enable announcement
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  The announcement display will be connected to student pages.
                </p>
              </div>
              <input
                type="checkbox"
                name="announcement_enabled"
                defaultChecked={settings.announcement_enabled}
                className="mt-1 h-5 w-5 accent-[#302B85]"
              />
            </label>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="announcement_title" className="mb-2 block text-sm font-medium text-gray-700">
                  Announcement title
                </label>
                <input
                  id="announcement_title"
                  name="announcement_title"
                  defaultValue={settings.announcement_title ?? ""}
                  maxLength={120}
                  placeholder="e.g. Weekly learning challenge"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
                />
              </div>

              <div>
                <label htmlFor="announcement_message" className="mb-2 block text-sm font-medium text-gray-700">
                  Announcement message
                </label>
                <textarea
                  id="announcement_message"
                  name="announcement_message"
                  defaultValue={settings.announcement_message ?? ""}
                  maxLength={1000}
                  rows={4}
                  placeholder="Write your message to BRINLO students..."
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
                />
              </div>

              <div>
                <label htmlFor="announcement_type" className="mb-2 block text-sm font-medium text-gray-700">
                  Announcement type
                </label>
                <select
                  id="announcement_type"
                  name="announcement_type"
                  defaultValue={settings.announcement_type}
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#302B85]"
                >
                  <option value="info">Information</option>
                  <option value="success">Success</option>
                  <option value="warning">Warning</option>
                </select>
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
            >
              <Save size={17} />
              Save General Settings
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
