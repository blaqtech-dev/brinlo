
import { redirect, notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import AccountControls from "./account-controls";
import {
  ArrowLeft,
  User,
  Mail,
  CalendarDays,
  Clock,
  FileText,
  BookOpen,
  Layers,
  ClipboardList,
  Trophy,
  CreditCard,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

function formatDate(value: string | null) {
  if (!value) return "Never";

  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function StudentDetailsPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm text-gray-500">Loading student details...</p>
        </div>
      }
    >
      <StudentDetailsContent params={params} />
    </Suspense>
  );
}

async function StudentDetailsContent({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  await connection();

  const { userId } = await params;

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      userId
    )
  ) {
    notFound();
  }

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

  if (userId === ADMIN_USER_ID) notFound();

  const admin = createAdminClient();

  const { data: userData, error: userError } =
    await admin.auth.admin.getUserById(userId);

  if (userError || !userData.user) notFound();

  const student = userData.user;

  const [
    subscriptionResult,
    paymentsResult,
    documentsResult,
    notesResult,
    decksResult,
    quizzesResult,
    xpResult,
    statusResult,
  ] = await Promise.all([
    admin
      .from("user_subscriptions")
      .select("plan_code, status, current_period_start, current_period_end, cancel_at_period_end")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),

    admin
      .from("payment_transactions")
      .select("id, plan_code, amount_kobo, currency, status, paid_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5),

    admin
      .from("documents")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),

    admin
      .from("note_files")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),

    admin
      .from("flashcard_decks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),

    admin
      .from("quiz_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId),

    admin
      .from("learning_xp_ledger")
      .select("activity_type, xp_amount, awarded_at")
      .eq("user_id", userId)
      .order("awarded_at", { ascending: false })
      .limit(8),

    admin
      .from("user_account_status")
      .select("status, reason, suspended_at")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (
    subscriptionResult.error ||
    paymentsResult.error ||
    documentsResult.error ||
    notesResult.error ||
    decksResult.error ||
    quizzesResult.error ||
    xpResult.error ||
    statusResult.error
  ) {
    throw new Error("Unable to load student details.");
  }

  const subscription = subscriptionResult.data;
  const payments = paymentsResult.data ?? [];
  const xpEntries = xpResult.data ?? [];
  const accountStatus = statusResult.data;

  let totalXP = 0;
let xpOffset = 0;
const xpBatchSize = 1000;

while (true) {
  const { data: xpBatch, error: xpTotalError } = await admin
    .from("learning_xp_ledger")
    .select("xp_amount")
    .eq("user_id", userId)
    .range(xpOffset, xpOffset + xpBatchSize - 1);

  if (xpTotalError) {
    throw new Error("Unable to calculate total student XP.");
  }

  totalXP += (xpBatch ?? []).reduce(
    (total, entry) => total + (entry.xp_amount ?? 0),
    0
  );

  if (!xpBatch || xpBatch.length < xpBatchSize) break;

  xpOffset += xpBatchSize;
}

  const isPro =
    subscription?.plan_code?.toLowerCase() === "pro" &&
    subscription?.status === "active";

  const isSuspended = accountStatus?.status === "suspended";

  return (
    <main className="min-h-screen bg-[#FAFAFC]">
      <header className="flex h-[72px] items-center border-b border-gray-200 bg-white px-5 sm:px-8">
        <Link
          href="/admin/users"
          className="mr-3 flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
        >
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="font-bold text-gray-900">Student Details</h1>
          <p className="text-xs text-gray-400">BRINLO Administration</p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-8">
        <section className="rounded-2xl border border-gray-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#302B85]/10 text-xl font-bold text-[#302B85]">
                {(student.user_metadata?.full_name || student.email || "S")
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {student.user_metadata?.full_name || "Student"}
                </h2>
                <p className="text-sm text-gray-500">{student.email}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    isPro
                      ? "bg-violet-50 text-violet-700"
                      : "bg-gray-100 text-gray-600"
                  }`}>
                    {isPro ? "Pro subscriber" : "Free plan"}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    isSuspended
                      ? "bg-red-50 text-red-700"
                      : "bg-emerald-50 text-emerald-700"
                  }`}>
                    {isSuspended ? "Suspended" : "Active"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard title="Uploaded PDFs" value={documentsResult.count ?? 0} icon={<FileText size={19} />} />
          <StatCard title="AI Notes files" value={notesResult.count ?? 0} icon={<BookOpen size={19} />} />
          <StatCard title="Flashcard decks" value={decksResult.count ?? 0} icon={<Layers size={19} />} />
          <StatCard title="Quiz attempts" value={quizzesResult.count ?? 0} icon={<ClipboardList size={19} />} />
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <h3 className="mb-5 font-semibold text-gray-900">Account Information</h3>
            <InfoRow icon={<User size={17} />} label="Full name" value={student.user_metadata?.full_name || "Not provided"} />
            <InfoRow icon={<Mail size={17} />} label="Email" value={student.email || "Not available"} />
            <InfoRow icon={<CalendarDays size={17} />} label="Registered" value={formatDate(student.created_at)} />
            <InfoRow icon={<Clock size={17} />} label="Last active" value={formatDate(student.last_sign_in_at ?? null)} />
            <InfoRow icon={<ShieldCheck size={17} />} label="Email verified" value={student.email_confirmed_at ? "Yes" : "No"} />
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6">
            <h3 className="mb-5 font-semibold text-gray-900">Subscription</h3>
            <InfoRow icon={<CreditCard size={17} />} label="Plan" value={subscription?.plan_code?.toUpperCase() || "FREE"} />
            <InfoRow icon={<ShieldCheck size={17} />} label="Subscription status" value={subscription?.status || "No subscription"} />
            <InfoRow icon={<CalendarDays size={17} />} label="Period started" value={formatDate(subscription?.current_period_start ?? null)} />
            <InfoRow icon={<CalendarDays size={17} />} label="Period ends" value={formatDate(subscription?.current_period_end ?? null)} />
            <InfoRow icon={<CreditCard size={17} />} label="Cancellation scheduled" value={subscription?.cancel_at_period_end ? "Yes" : "No"} />
          </div>
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-6">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="font-semibold text-gray-900">Learning XP</h3>
            <span className="flex items-center gap-2 font-bold text-[#302B85]">
              <Trophy size={18} />
              {totalXP.toLocaleString("en-NG")} XP
            </span>
          </div>

          {xpEntries.length === 0 ? (
            <p className="text-sm text-gray-500">No learning activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {xpEntries.map((entry, index) => (
                <div key={`${entry.activity_type}-${entry.awarded_at}-${index}`} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-800">
                      {entry.activity_type.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs text-gray-400">{formatDate(entry.awarded_at)}</p>
                  </div>
                  <span className="text-sm font-semibold text-emerald-600">
                    +{entry.xp_amount} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-6">
          <h3 className="mb-5 font-semibold text-gray-900">Recent Payments</h3>
          {payments.length === 0 ? (
            <p className="text-sm text-gray-500">No payment records found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-left text-sm">
                <thead className="text-xs uppercase text-gray-400">
                  <tr>
                    <th className="pb-3">Plan</th>
                    <th className="pb-3">Amount</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="py-3 font-medium text-gray-800">{payment.plan_code.toUpperCase()}</td>
                      <td className="py-3 text-gray-600">
                        {payment.currency} {(payment.amount_kobo / 100).toLocaleString("en-NG")}
                      </td>
                      <td className="py-3 text-gray-600">{payment.status}</td>
                      <td className="py-3 text-gray-500">{formatDate(payment.paid_at ?? payment.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <AccountControls
  userId={userId}
  isSuspended={isSuspended}
/>

        {isSuspended && (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <h3 className="font-semibold text-red-800">Account suspension</h3>
            <p className="mt-2 text-sm text-red-700">
              {accountStatus?.reason || "No suspension reason provided."}
            </p>
            <p className="mt-2 text-xs text-red-600">
              Suspended: {formatDate(accountStatus?.suspended_at ?? null)}
            </p>
          </section>
        )}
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
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
        {icon}
      </div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{value.toLocaleString("en-NG")}</p>
    </div>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-gray-100 py-3 last:border-0">
      <span className="text-gray-400">{icon}</span>
      <span className="w-36 shrink-0 text-sm text-gray-500">{label}</span>
      <span className="break-all text-right text-sm font-medium text-gray-800">{value}</span>
    </div>
  );
}
