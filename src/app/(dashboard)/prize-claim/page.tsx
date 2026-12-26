
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PrizeClaimForm from "@/components/prize-claim-form";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

export default function PrizeClaimPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FAFAFC] px-5 py-10">
          <div className="mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-8">
            <p className="text-sm text-gray-500">
              Loading your prize claim...
            </p>
          </div>
        </main>
      }
    >
      <PrizeClaimContent />
    </Suspense>
  );
}

async function PrizeClaimContent() {
  await connection();

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims?.sub) {
    redirect("/login");
  }

  const userId = authData.claims.sub;

  const { data: claim, error } = await supabase
    .from("weekly_prize_claims")
    .select(`
      id,
      week_start,
      week_end,
      weekly_xp,
      prize_amount_kobo,
      currency,
      status,
      claim_deadline,
      bank_name,
      account_name,
      account_number,
      submitted_at,
      paid_at,
      payment_reference
    `)
    .eq("winner_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return (
      <main className="min-h-screen bg-[#FAFAFC] px-5 py-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-6">
          <h1 className="font-bold text-gray-900">
            Unable to load your prize claim
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Please refresh the page and try again.
          </p>
        </div>
      </main>
    );
  }

  if (!claim) {
    return (
      <main className="min-h-screen bg-[#FAFAFC] px-5 py-12">
        <div className="mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900">
            No prize claim available
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            You don't currently have a weekly prize to claim.
          </p>
        </div>
      </main>
    );
  }

  const prize = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(claim.prize_amount_kobo / 100);

  const deadlinePassed =
    claim.claim_deadline !== null &&
    new Date(claim.claim_deadline).getTime() < Date.now();

  const canSubmit =
    claim.status === "awaiting_claim" && !deadlinePassed;

  const statusLabels: Record<string, string> = {
    awaiting_claim: "Awaiting your claim",
    submitted: "Claim submitted",
    under_review: "Under review",
    approved: "Approved",
    paid: "Payment completed",
    rejected: "Claim rejected",
    expired: "Claim window expired",
  };

  return (
    <main className="min-h-screen bg-[#FAFAFC] px-5 py-10 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <a
          href="/leaderboard"
          className="text-sm font-medium text-[#302B85] hover:underline"
        >
          ← Back to Leaderboard
        </a>

        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6">
            <p className="text-sm font-semibold text-[#302B85]">
              BRINLO WEEKLY REWARD
            </p>

            <h1 className="mt-2 text-2xl font-bold text-gray-900">
              Claim your prize
            </h1>

            <p className="mt-2 text-sm leading-6 text-gray-500">
              Congratulations on finishing at the top of the weekly
              leaderboard. Submit your bank details to receive your reward.
            </p>
          </div>

          <div className="rounded-xl bg-[#302B85]/5 p-5">
            <p className="text-sm text-gray-500">Your reward</p>
            <p className="mt-1 text-3xl font-bold text-[#302B85]">
              {prize}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-400">Weekly XP</p>
                <p className="mt-1 font-semibold text-gray-900">
                  {claim.weekly_xp} XP
                </p>
              </div>

              <div>
                <p className="text-gray-400">Competition week</p>
                <p className="mt-1 font-semibold text-gray-900">
                  {formatDate(claim.week_start)} –{" "}
                  {formatDate(claim.week_end)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <span className="inline-flex rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700">
              {statusLabels[claim.status] ?? claim.status}
            </span>
          </div>

          {canSubmit && (
            <div className="mt-7">
              <h2 className="font-semibold text-gray-900">
                Bank account details
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Enter the account where you want your ₦2,000 reward sent.
              </p>

              <div className="mt-5">
                <PrizeClaimForm claimId={claim.id} />
              </div>

              <p className="mt-4 text-xs leading-5 text-gray-400">
                Your payout information is private and only accessible
                to you and authorised BRINLO administrators.
                Claim deadline:{" "}
                {formatDate(claim.claim_deadline!)}.
              </p>
            </div>
          )}

          {deadlinePassed && claim.status === "awaiting_claim" && (
            <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              The submission window for this prize has closed.
              Please contact BRINLO support if you believe this is an error.
            </p>
          )}

          {["submitted", "under_review", "approved"].includes(claim.status) && (
            <div className="mt-6 rounded-xl bg-blue-50 p-4">
              <p className="font-semibold text-blue-800">
                Your details have been received.
              </p>
              <p className="mt-1 text-sm text-blue-700">
                BRINLO will review your claim and update its status here.
              </p>
            </div>
          )}

          {claim.status === "paid" && (
            <div className="mt-6 rounded-xl bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-800">
                Your prize has been marked as paid.
              </p>
              <p className="mt-1 text-sm text-emerald-700">
                Payment reference: {claim.payment_reference}
              </p>
            </div>
          )}

          {claim.status === "rejected" && (
            <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
              Your claim was rejected. Please contact BRINLO support
              for assistance.
            </p>
          )}

          {claim.status === "expired" && (
            <p className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
              This prize claim has expired.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
