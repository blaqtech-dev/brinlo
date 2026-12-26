
"use client";

import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";

export default function UpgradeButton() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleUpgrade() {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/payments/initialize", {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to initialize payment."
        );
      }

      if (!result.authorizationUrl) {
        throw new Error("Payment authorization URL is missing.");
      }

      window.location.href = result.authorizationUrl;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleUpgrade}
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {loading ? (
          <>
            <Loader2 size={17} className="animate-spin" />
            Preparing payment...
          </>
        ) : (
          <>
            Upgrade to Pro
            <ArrowRight size={17} />
          </>
        )}
      </button>

      {error && (
        <p className="mt-3 text-center text-xs text-red-600">
          {error}
        </p>
      )}

      <p className="mt-3 text-center text-xs text-gray-400">
        Secure monthly payment powered by Paystack.
      </p>
    </div>
  );
}
