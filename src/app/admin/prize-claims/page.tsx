
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import PrizeClaimsTable from "@/components/admin/prize-claims-table";

export default function PrizeClaimsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FAFAFC] p-8">
          Loading prize claims...
        </main>
      }
    >
      <PrizeClaimsContent />
    </Suspense>
  );
}

async function PrizeClaimsContent() {
  await connection();

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  const claims = authData?.claims;

  if (
    authError ||
    claims?.sub !== "a92e862a-b7f3-46ec-921d-6bba60b7d5f3" ||
    claims?.app_metadata?.role !== "admin"
  ) {
    redirect("/dashboard");
  }

  const { data, error } = await supabase.rpc(
    "admin_get_weekly_prize_claims"
  );

  return (
    <main className="min-h-screen bg-[#FAFAFC] px-4 py-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <a
            href="/admin"
            className="text-sm font-medium text-[#302B85] hover:underline"
          >
            ← Back to Admin
          </a>

          <div className="mt-5">
            <p className="text-sm font-semibold text-[#302B85]">
              BRINLO ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-900">
              Prize Claims
            </h1>
            <p className="mt-2 text-sm text-gray-500">
              Review weekly winners and manage their ₦2,000 rewards.
            </p>
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
            Could not load prize claims: {error.message}
          </div>
        ) : (
          <PrizeClaimsTable claims={data ?? []} />
        )}
      </div>
    </main>
  );
}
