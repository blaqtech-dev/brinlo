
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ArrowLeft,
  Users,
  UserCheck,
  UserX,
  Crown,
  Search,
  ShieldCheck,
} from "lucide-react";
import UsersTable from "./users-table";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm text-gray-500">Loading student management...</p>
        </div>
      }
    >
      <AdminUsersContent />
    </Suspense>
  );
}

async function AdminUsersContent() {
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

  const { data: authData, error: usersError } =
    await admin.auth.admin.listUsers({
      page: 1,
      perPage: 100,
    });

  if (usersError) {
    throw new Error("Unable to load student accounts.");
  }

  const students = authData.users.filter(
    (user) => user.id !== ADMIN_USER_ID
  );

  const studentIds = students.map((user) => user.id);

  const [
    subscriptionsResult,
    statusesResult,
    xpResult,
  ] = await Promise.all([
    admin
      .from("user_subscriptions")
      .select("user_id, plan_code, status, current_period_end")
      .in("user_id", studentIds),

    admin
      .from("user_account_status")
      .select("user_id, status")
      .in("user_id", studentIds),

    admin
      .from("learning_xp_ledger")
      .select("user_id, xp_amount")
      .in("user_id", studentIds),
  ]);

  if (
    subscriptionsResult.error ||
    statusesResult.error ||
    xpResult.error
  ) {
    throw new Error("Unable to load student statistics.");
  }

  const subscriptions = subscriptionsResult.data ?? [];
  const statuses = statusesResult.data ?? [];
  const xpEntries = xpResult.data ?? [];

  const activeStudents = statuses.filter(
    (item) => item.status === "active"
  ).length;

  const suspendedStudents = statuses.filter(
    (item) => item.status === "suspended"
  ).length;

  const proStudents = subscriptions.filter(
    (item) =>
      item.plan_code?.toLowerCase() === "pro" &&
      item.status === "active"
  ).length;

  const totalXP = xpEntries.reduce(
    (total, item) => total + (item.xp_amount ?? 0),
    0
  );

  const subscriptionByUser = new Map(
    subscriptions.map((item) => [item.user_id, item])
  );

  const statusByUser = new Map(
    statuses.map((item) => [item.user_id, item.status])
  );

  const xpByUser = new Map<string, number>();

  for (const entry of xpEntries) {
    xpByUser.set(
      entry.user_id,
      (xpByUser.get(entry.user_id) ?? 0) + (entry.xp_amount ?? 0)
    );
  }

  const formatDate = (value: string | null) => {
    if (!value) return "Never";
    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
    }).format(new Date(value));
  };

  const studentRows = students.map((student) => {
  const subscription = subscriptionByUser.get(student.id);

  const isPro =
    subscription?.plan_code?.toLowerCase() === "pro" &&
    subscription?.status === "active";

  return {
    id: student.id,
    name: student.user_metadata?.full_name || "Student",
    email: student.email || "",
    plan: isPro ? "Pro" : "Free",
    xp: xpByUser.get(student.id) ?? 0,
    joined: formatDate(student.created_at),
    lastActive: formatDate(student.last_sign_in_at ?? null),
    status: statusByUser.get(student.id) ?? "active",
  };
});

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
            <h1 className="font-bold text-gray-900">Student Management</h1>
            <p className="text-xs text-gray-400">BRINLO Administration</p>
          </div>
        </div>

        <span className="flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          <ShieldCheck size={14} />
          Admin access
        </span>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold tracking-tight text-gray-900">
            Students
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Monitor student accounts, subscriptions and learning progress.
          </p>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Students"
            value={students.length}
            icon={<Users size={20} />}
          />
          <StatCard
            title="Active Accounts"
            value={students.length - suspendedStudents}
            icon={<UserCheck size={20} />}
          />
          <StatCard
            title="Suspended Accounts"
            value={suspendedStudents}
            icon={<UserX size={20} />}
          />
          <StatCard
            title="Pro Subscribers"
            value={proStudents}
            icon={<Crown size={20} />}
          />
        </div>

        <UsersTable students={studentRows} />

<div className="mt-4 text-xs text-gray-400">
  Total learning XP across listed students:{" "}
  {totalXP.toLocaleString("en-NG")}
</div>
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
        {icon}
      </div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-gray-900">
        {value.toLocaleString("en-NG")}
      </p>
    </div>
  );
}
