import Link from "next/link";
import {
  UserRound,
  CreditCard,
  CalendarDays,
  ArrowUpRight,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";
import CancelSubscriptionButton from "@/components/settings/cancel-subscription-button";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";

import { Suspense } from "react";

function formatDate(date: string | null) {
  if (!date) return "Not available";

  return new Intl.DateTimeFormat("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(date));
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount / 100);
}

async function SettingsContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const fullName =
    user.user_metadata?.full_name || "BRINLO Student";

  const email = user.email || "No email available";

  const now = new Date();

  const { data: subscription } = await supabase
    .from("user_subscriptions")
    .select(
      "plan_code, status, current_period_start, current_period_end, cancel_at_period_end"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  const { data: plan } = await supabase
    .from("subscription_plans")
    .select("name, amount_kobo, currency")
    .eq("code", subscription?.plan_code || "free")
    .maybeSingle();

  const { data: payments } = await supabase
    .from("payment_transactions")
    .select(
      "id, provider_reference, amount_kobo, currency, status, paid_at, created_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  const isPro =
    subscription?.plan_code === "pro" &&
    subscription.status === "active" &&
    new Date(subscription.current_period_end).getTime() > now.getTime();

  const planName = isPro ? "BRINLO Pro" : "Free Plan";

  return (
    <main className="min-h-screen px-5 py-8 md:px-10 md:py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-9">
          <p className="text-sm font-medium text-[#302B85]">
            Your account
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900">
            Settings
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Manage your account, subscription and billing information.
          </p>
        </div>

        {/* Account information */}
        <section className="mb-7 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-[#302B85]">
              <UserRound size={21} />
            </div>

            <div>
              <h2 className="font-semibold text-gray-900">
                Account information
              </h2>
              <p className="text-sm text-gray-500">
                Your BRINLO account details.
              </p>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                Full name
              </p>
              <p className="mt-2 font-medium text-gray-800">
                {fullName}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                Email address
              </p>
              <p className="mt-2 break-all font-medium text-gray-800">
                {email}
              </p>
            </div>
          </div>
        </section>

        {/* Subscription */}
        <section className="mb-7 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-[#302B85]">
              <CreditCard size={21} />
            </div>

            <div>
              <h2 className="font-semibold text-gray-900">
                Subscription
              </h2>
              <p className="text-sm text-gray-500">
                Manage your BRINLO plan.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 bg-[#FAFAFC] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-gray-500">
                  Current plan
                </p>

                <h3 className="mt-1 text-xl font-bold text-gray-900">
                  {planName}
                </h3>

                {isPro && (
                  <p className="mt-1 text-sm text-gray-500">
                    {formatAmount(
                      plan?.amount_kobo || 250000,
                      plan?.currency || "NGN"
                    )}{" "}
                    / month
                  </p>
                )}
              </div>

              <span
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  isPro
                    ? "bg-green-50 text-green-700"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {isPro ? "Active" : "Free"}
              </span>
            </div>

            {isPro && subscription && (
              <div className="mt-6 grid gap-5 border-t border-gray-200 pt-5 sm:grid-cols-2">
                <div>
                  <p className="flex items-center gap-2 text-xs text-gray-400">
                    <CalendarDays size={14} />
                    Started
                  </p>

                  <p className="mt-2 text-sm font-medium text-gray-800">
                    {formatDate(subscription.current_period_start)}
                  </p>
                </div>

                <div>
                  <p className="flex items-center gap-2 text-xs text-gray-400">
                    <CalendarDays size={14} />
                    {subscription.cancel_at_period_end
                      ? "Pro access ends"
                      : "Next renewal"}
                  </p>

                  <p className="mt-2 text-sm font-medium text-gray-800">
                    {formatDate(subscription.current_period_end)}
                  </p>
                </div>
              </div>
            )}

            {isPro && subscription?.cancel_at_period_end && (
              <div className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
                Your subscription is set to cancel. You can continue
                enjoying Pro until your current billing period ends.
              </div>
            )}

            {isPro &&
  subscription &&
  !subscription.cancel_at_period_end && (
    <CancelSubscriptionButton />
  )}

            {!isPro && (
              <div className="mt-5">
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
                >
                  Upgrade to Pro
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Payment history */}
        <section className="mb-7 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-[#302B85]">
              <ReceiptText size={21} />
            </div>

            <div>
              <h2 className="font-semibold text-gray-900">
                Payment history
              </h2>
              <p className="text-sm text-gray-500">
                Your recent BRINLO payments.
              </p>
            </div>
          </div>

          {!payments || payments.length === 0 ? (
            <div className="rounded-xl bg-[#FAFAFC] px-5 py-10 text-center">
              <ReceiptText
                size={28}
                className="mx-auto text-gray-300"
              />
              <p className="mt-3 text-sm font-medium text-gray-700">
                No payments yet
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Your payment records will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="border-b border-gray-100 text-xs text-gray-400">
                    <th className="pb-3 font-medium">Date</th>
                    <th className="pb-3 font-medium">Reference</th>
                    <th className="pb-3 font-medium">Amount</th>
                    <th className="pb-3 font-medium">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {payments.map((payment) => (
                    <tr
                      key={payment.id}
                      className="border-b border-gray-50 last:border-0"
                    >
                      <td className="py-4 text-sm text-gray-600">
                        {formatDate(
                          payment.paid_at || payment.created_at
                        )}
                      </td>

                      <td className="py-4 text-xs text-gray-500">
                        {payment.provider_reference.slice(0, 16)}
                        ...
                      </td>

                      <td className="py-4 text-sm font-medium text-gray-800">
                        {formatAmount(
                          payment.amount_kobo,
                          payment.currency
                        )}
                      </td>

                      <td className="py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            payment.status === "success"
                              ? "bg-green-50 text-green-700"
                              : payment.status === "failed"
                                ? "bg-red-50 text-red-700"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {payment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Security */}
        <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600">
              <ShieldCheck size={20} />
            </div>

            <div>
              <h2 className="font-semibold text-gray-900">
                Account security
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Your account and payment information are protected
                by BRINLO and Supabase.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen px-5 py-8 md:px-10 md:py-10">
          <div className="mx-auto max-w-5xl animate-pulse">
            <div className="mb-9">
              <div className="h-4 w-24 rounded bg-gray-200" />
              <div className="mt-3 h-9 w-48 rounded bg-gray-200" />
              <div className="mt-3 h-4 w-72 rounded bg-gray-200" />
            </div>

            <div className="space-y-7">
              <div className="h-40 rounded-2xl bg-gray-100" />
              <div className="h-64 rounded-2xl bg-gray-100" />
              <div className="h-72 rounded-2xl bg-gray-100" />
            </div>
          </div>
        </main>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}