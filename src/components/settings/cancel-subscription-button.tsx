
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, X } from "lucide-react";

export default function CancelSubscriptionButton() {
  const router = useRouter();

  const [showConfirmation, setShowConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleCancellation() {
    try {
      setLoading(true);
      setError("");

    const response = await fetch("/api/payments/cancel-subscription", {
  method: "POST",
  credentials: "same-origin",
  headers: {
    "Content-Type": "application/json",
  },
});

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to cancel your subscription."
        );
      }

      setShowConfirmation(false);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 border-t border-gray-200 pt-5">
      {!showConfirmation ? (
        <div>
          <button
            type="button"
            onClick={() => setShowConfirmation(true)}
            className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
          >
            Cancel subscription
          </button>

          <p className="mt-2 text-xs text-gray-400">
            You will retain Pro access until your current billing
            period ends.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-red-200 bg-red-50/50 p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <AlertTriangle size={20} />
            </div>

            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">
                Cancel BRINLO Pro?
              </h3>

              <p className="mt-2 text-sm leading-6 text-gray-600">
                Your automatic monthly renewal will be stopped.
                You will still enjoy all Pro features until your
                current billing period ends.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowConfirmation(false);
                setError("");
              }}
              disabled={loading}
              aria-label="Close confirmation"
              className="text-gray-400 transition hover:text-gray-700"
            >
              <X size={19} />
            </button>
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCancellation}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Cancelling...
                </>
              ) : (
                "Confirm cancellation"
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowConfirmation(false)}
              disabled={loading}
              className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
            >
              Keep my Pro plan
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
