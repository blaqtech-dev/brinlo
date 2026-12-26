
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  ArrowLeft,
  CreditCard,
  Crown,
  Banknote,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_USER_ID = "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export default function AdminSubscriptionsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm text-gray-500">
            Loading subscription management...
          </p>
        </div>
      }
    >
      <AdminSubscriptionsContent />
    </Suspense>
  );
}

async function AdminSubscriptionsContent() {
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

  const [subscriptionsResult, paymentsResult] =
    studentIds.length > 0
      ? await Promise.all([
          admin
            .from("user_subscriptions")
            .select(
              "id, user_id, plan_code, status, provider, current_period_start, current_period_end, cancel_at_period_end, created_at"
            )
            .in("user_id", studentIds)
            .order("created_at", { ascending: false }),

          admin
            .from("payment_transactions")
            .select(
              "id, user_id, plan_code, provider, provider_reference, amount_kobo, currency, status, paid_at, created_at"
            )
            .in("user_id", studentIds)
            .order("created_at", { ascending: false }),
        ])
      : [
          { data: [], error: null },
          { data: [], error: null },
        ];

  if (subscriptionsResult.error || paymentsResult.error) {
    throw new Error("Unable to load subscription and payment records.");
  }

  const subscriptions = subscriptionsResult.data ?? [];
  const payments = paymentsResult.data ?? [];

  const studentById = new Map(
    students.map((student) => [
      student.id,
      {
        name: student.user_metadata?.full_name || "Student",
        email: student.email || "No email",
      },
    ])
  );

  const activeSubscriptions = subscriptions.filter(
    (item) => item.status === "active"
  );

  const successfulPayments = payments.filter(
    (item) => item.status === "success"
  );

  const totalRevenueKobo = successfulPayments.reduce(
    (total, payment) => total + (payment.amount_kobo ?? 0),
    0
  );

  const formatDate = (value: string | null) => {
    if (!value) return "—";

    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
    }).format(new Date(value));
  };

  const formatMoney = (amountKobo: number, currency: string | null) => {
    const safeCurrency = currency || "NGN";

    try {
      return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: safeCurrency,
      }).format(amountKobo / 100);
    } catch {
      return `${safeCurrency} ${(amountKobo / 100).toLocaleString("en-NG")}`;
    }
  };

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
            <h1 className="font-bold text-gray-900">
              Subscription Management
            </h1>
            <p className="text-xs text-gray-400">
              BRINLO Administration
            </p>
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
            Subscriptions & Payments
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Monitor Pro subscriptions, payment activity and platform revenue.
          </p>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Subscriptions"
            value={subscriptions.length.toLocaleString("en-NG")}
            icon={<CreditCard size={20} />}
          />

          <StatCard
            title="Active Subscriptions"
            value={activeSubscriptions.length.toLocaleString("en-NG")}
            icon={<Crown size={20} />}
          />

          <StatCard
            title="Successful Payments"
            value={successfulPayments.length.toLocaleString("en-NG")}
            icon={<Receipt size={20} />}
          />

          <StatCard
            title="Total Revenue"
            value={formatMoney(totalRevenueKobo, "NGN")}
            icon={<Banknote size={20} />}
          />
        </div>

        <section className="mb-8 overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-5">
            <h3 className="font-bold text-gray-900">
              Student Subscriptions
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              All subscription records associated with student accounts.
            </p>
          </div>

          {subscriptions.length === 0 ? (
            <EmptyState message="No subscription records found." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Student</th>
                    <th className="px-5 py-4 font-semibold">Plan</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 font-semibold">Provider</th>
                    <th className="px-5 py-4 font-semibold">Period Start</th>
                    <th className="px-5 py-4 font-semibold">Period End</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {subscriptions.map((subscription) => {
                    const student = studentById.get(subscription.user_id);

                    return (
                      <tr key={subscription.id} className="hover:bg-gray-50/70">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {student?.name || "Student"}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            {student?.email || "No email"}
                          </p>
                        </td>

                        <td className="px-5 py-4 font-medium text-gray-700">
                          {subscription.plan_code?.toUpperCase() || "—"}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge status={subscription.status} />
                          {subscription.cancel_at_period_end && (
                            <p className="mt-1 text-xs text-amber-600">
                              Cancels at period end
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {subscription.provider || "—"}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatDate(subscription.current_period_start)}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatDate(subscription.current_period_end)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <div className="border-b border-gray-100 px-5 py-5">
            <h3 className="font-bold text-gray-900">
              Payment History
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Student payment transactions, including their references and amounts.
            </p>
          </div>

          {payments.length === 0 ? (
            <EmptyState message="No payment transactions found." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Student</th>
                    <th className="px-5 py-4 font-semibold">Reference</th>
                    <th className="px-5 py-4 font-semibold">Amount</th>
                    <th className="px-5 py-4 font-semibold">Provider</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 font-semibold">Date</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {payments.slice(0, 50).map((payment) => {
                    const student = studentById.get(payment.user_id);

                    return (
                      <tr key={payment.id} className="hover:bg-gray-50/70">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-900">
                            {student?.name || "Student"}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            {student?.email || "No email"}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-xs text-gray-500">
                          {payment.provider_reference || "—"}
                        </td>

                        <td className="px-5 py-4 font-semibold text-gray-800">
                          {formatMoney(
                            payment.amount_kobo ?? 0,
                            payment.currency
                          )}
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {payment.provider || "—"}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge status={payment.status} />
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatDate(payment.paid_at || payment.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-4 text-xs text-gray-400">
          Showing the latest 50 payment records. Revenue is calculated from
          successful transactions only.
        </p>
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
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
        {icon}
      </div>
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight text-gray-900">
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ status }: { status: string | null }) {
  const isActive = status === "active" || status === "success";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        isActive
          ? "bg-emerald-50 text-emerald-700"
          : "bg-gray-100 text-gray-600"
      }`}
    >
      {status || "Unknown"}
    </span>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="px-5 py-12 text-center text-sm text-gray-400">
      {message}
    </div>
  );
}
