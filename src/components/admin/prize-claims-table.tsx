
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  CreditCard,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { updatePrizeClaimAction } from "@/app/admin/prize-claims/actions";

type Claim = {
  claim_id: string;
  week_start: string;
  week_end: string;
  winner_user_id: string;
  winner_name: string;
  winner_email: string;
  weekly_xp: number;
  prize_amount_kobo: number;
  currency: string;
  status: string;
  claim_deadline: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  paid_at: string | null;
  payment_reference: string | null;
  admin_note: string | null;
  created_at: string;
};

type ClaimStatus =
  | "under_review"
  | "approved"
  | "paid"
  | "rejected";

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function formatMoney(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);
}

const statusStyles: Record<string, string> = {
  awaiting_claim: "bg-amber-50 text-amber-700",
  submitted: "bg-blue-50 text-blue-700",
  under_review: "bg-violet-50 text-violet-700",
  approved: "bg-emerald-50 text-emerald-700",
  paid: "bg-green-100 text-green-800",
  rejected: "bg-red-50 text-red-700",
  expired: "bg-gray-100 text-gray-600",
};

function ClaimCard({ claim }: { claim: Claim }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [adminNote, setAdminNote] = useState(
    claim.admin_note ?? ""
  );
  const [paymentReference, setPaymentReference] = useState(
    claim.payment_reference ?? ""
  );
  const [message, setMessage] = useState("");

  function updateStatus(status: ClaimStatus) {
    setMessage("");

    startTransition(async () => {
      const result = await updatePrizeClaimAction(
        claim.claim_id,
        status,
        adminNote,
        paymentReference
      );

      setMessage(result.message);

      if (result.success) {
        router.refresh();
      }
    });
  }

  const canReview = claim.status === "submitted";
  const canApprove = claim.status === "under_review";
  const canPay = claim.status === "approved";

  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
            Competition week
          </p>
          <h3 className="mt-1 font-semibold text-gray-900">
            {formatDate(claim.week_start)} –{" "}
            {formatDate(claim.week_end)}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Claim ID: {claim.claim_id}
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
            statusStyles[claim.status] ??
            "bg-gray-100 text-gray-600"
          }`}
        >
          {claim.status.replaceAll("_", " ")}
        </span>
      </div>

      <div className="my-5 grid gap-4 border-y border-gray-100 py-5 sm:grid-cols-3">
        <div>
          <p className="text-xs text-gray-400">Winner</p>
          <p className="mt-1 font-semibold text-gray-900">
            {claim.winner_name}
          </p>
          <p className="break-all text-sm text-gray-500">
            {claim.winner_email}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-400">Weekly XP</p>
          <p className="mt-1 text-xl font-bold text-gray-900">
            {claim.weekly_xp} XP
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-400">Prize</p>
          <p className="mt-1 text-xl font-bold text-[#302B85]">
            {formatMoney(claim.prize_amount_kobo)}
          </p>
        </div>
      </div>

      {claim.bank_name ? (
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
          <div className="mb-3 flex items-center gap-2">
            <CreditCard size={17} className="text-[#302B85]" />
            <h4 className="text-sm font-semibold text-gray-900">
              Private payout details
            </h4>
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <p className="text-gray-400">Bank</p>
              <p className="font-medium text-gray-800">
                {claim.bank_name}
              </p>
            </div>
            <div>
              <p className="text-gray-400">Account name</p>
              <p className="font-medium text-gray-800">
                {claim.account_name}
              </p>
            </div>
            <div>
              <p className="text-gray-400">Account number</p>
              <p className="font-medium text-gray-800">
                {claim.account_number}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-700">
          The winner has not submitted payout details yet.
        </p>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-xs font-medium text-gray-500">
            Admin note
          </label>
          <textarea
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Optional internal note..."
            className="mt-1 w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-[#302B85]"
          />
        </div>

        {canPay && (
          <div>
            <label className="text-xs font-medium text-gray-500">
              Payment reference *
            </label>
            <input
              value={paymentReference}
              onChange={(e) =>
                setPaymentReference(e.target.value)
              }
              maxLength={150}
              placeholder="Enter bank transfer reference"
              className="mt-1 w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-[#302B85]"
            />
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {canReview && (
          <>
            <button
              disabled={isPending}
              onClick={() => updateStatus("under_review")}
              className="flex items-center gap-2 rounded-lg bg-[#302B85] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              <ShieldCheck size={16} />
              Review claim
            </button>

            <button
              disabled={isPending}
              onClick={() => updateStatus("rejected")}
              className="flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-50"
            >
              <XCircle size={16} />
              Reject
            </button>
          </>
        )}

        {canApprove && (
          <>
            <button
              disabled={isPending}
              onClick={() => updateStatus("approved")}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              Approve claim
            </button>

            <button
              disabled={isPending}
              onClick={() => updateStatus("rejected")}
              className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}

        {canPay && (
          <button
            disabled={isPending || !paymentReference.trim()}
            onClick={() => updateStatus("paid")}
            className="flex items-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <CheckCircle2 size={16} />
            Mark as paid
          </button>
        )}

        {claim.status === "awaiting_claim" && (
          <span className="flex items-center gap-2 text-sm text-amber-700">
            <Clock3 size={16} />
            Waiting for winner to submit details
          </span>
        )}

        {claim.status === "paid" && (
          <p className="text-sm font-medium text-green-700">
            Paid on {formatDate(claim.paid_at)}
            {claim.payment_reference
              ? ` · Ref: ${claim.payment_reference}`
              : ""}
          </p>
        )}
      </div>

      {message && (
        <p className="mt-3 text-sm text-gray-600" aria-live="polite">
          {message}
        </p>
      )}

      {isPending && (
        <p className="mt-2 text-xs text-gray-400">
          Updating claim...
        </p>
      )}
    </article>
  );
}

export default function PrizeClaimsTable({
  claims,
}: {
  claims: Claim[];
}) {
  if (!claims.length) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-12 text-center">
        <CreditCard
          size={32}
          className="mx-auto text-gray-300"
        />
        <h2 className="mt-4 font-semibold text-gray-900">
          No prize claims yet
        </h2>
        <p className="mt-2 text-sm text-gray-500">
          Weekly winner claims will appear here after competitions close.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-500">
          {claims.length} prize claim{claims.length === 1 ? "" : "s"}
        </p>
        <p className="text-xs text-gray-400">
          Private admin view · Payout information is confidential
        </p>
      </div>

      {claims.map((claim) => (
        <ClaimCard key={claim.claim_id} claim={claim} />
      ))}
    </div>
  );
}
