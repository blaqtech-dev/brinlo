
"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { submitPrizeClaimAction } from "@/app/(dashboard)/prize-claim/actions";

export default function PrizeClaimForm({
  claimId,
}: {
  claimId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [bankName, setBankName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    startTransition(async () => {
      const result = await submitPrizeClaimAction(
        claimId,
        bankName,
        accountName,
        accountNumber
      );

      setMessage(result.message);

      if (result.success) {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="text-sm font-medium text-gray-700">
          Bank name
        </label>
        <input
          required
          value={bankName}
          onChange={(event) => setBankName(event.target.value)}
          maxLength={100}
          placeholder="e.g. GTBank"
          autoComplete="organization"
          className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700">
          Account name
        </label>
        <input
          required
          value={accountName}
          onChange={(event) => setAccountName(event.target.value)}
          maxLength={150}
          placeholder="Name registered with your bank"
          autoComplete="name"
          className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700">
          Account number
        </label>
        <input
          required
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={accountNumber}
          onChange={(event) =>
            setAccountNumber(
              event.target.value.replace(/\D/g, "").slice(0, 10)
            )
          }
          placeholder="Enter your 10-digit account number"
          className="mt-1.5 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
        />
        <p className="mt-1 text-xs text-gray-400">
          {accountNumber.length}/10 digits
        </p>
      </div>

      <button
        type="submit"
        disabled={
          isPending ||
          !bankName.trim() ||
          !accountName.trim() ||
          accountNumber.length !== 10
        }
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? (
          <>
            <LoaderCircle size={17} className="animate-spin" />
            Submitting...
          </>
        ) : (
          <>
            <CheckCircle2 size={17} />
            Submit prize claim
          </>
        )}
      </button>

      {message && (
        <p
          aria-live="polite"
          className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600"
        >
          {message}
        </p>
      )}
    </form>
  );
}
