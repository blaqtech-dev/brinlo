
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ShieldCheck,
  Users,
  Trophy,
  CreditCard,
  Settings,
} from "lucide-react";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const ADMIN_USER_ID =
  "a92e862a-b7f3-46ec-921d-6bba60b7d5f3";

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
          <p className="text-sm text-gray-500">
            Loading BRINLO Admin...
          </p>
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  await connection();

  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    redirect("/login");
  }

  const claims = data.claims as {
    sub?: string;
    app_metadata?: {
      role?: string;
    };
  };

  // Only the designated administrator can enter.
  if (
    claims.sub !== ADMIN_USER_ID ||
    claims.app_metadata?.role !== "admin"
  ) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC]">
      <header className="flex h-[72px] items-center justify-between border-b border-gray-200 bg-white px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85]/10">
            <ShieldCheck className="text-[#302B85]" size={22} />
          </div>
          <div>
            <h1 className="font-bold text-gray-900">BRINLO Admin</h1>
            <p className="text-xs text-gray-400">
              Platform administration
            </p>
          </div>
        </div>

        <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
          Administrator
        </span>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900">
            Welcome to BRINLO Admin
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Manage your learning platform from one secure place.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Prize Claims",
              description: "Review weekly winner claims and payments.",
              icon: Trophy,
              status: "Review winner claims",
            },
            {
              title: "Users",
              description: "Monitor registered BRINLO students.",
              icon: Users,
             status: "Manage students",
            },
            {
              title: "Subscriptions",
              description: "Manage Free and Pro accounts.",
              icon: CreditCard,
              status: "View subscriptions",
            },
            {
              title: "Platform Settings",
              description: "Manage platform configuration.",
              icon: Settings,
             status: "Configure platform",
            },
          ].map((item) => (
           <a
  key={item.title}
  href={
   item.title === "Prize Claims"
  ? "/admin/prize-claims"
 : item.title === "Users"
  ? "/admin/users"
  : item.title === "Subscriptions"
  ? "/admin/subscriptions"
  : item.title === "Platform Settings"
    ? "/admin/settings"
    : undefined
  }
  className="block rounded-xl border border-gray-200 bg-white p-5 transition hover:-translate-y-1 hover:border-[#302B85]/30 hover:shadow-md"
>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
                <item.icon size={21} />
              </div>

              <h3 className="font-semibold text-gray-900">
                {item.title}
              </h3>

              <p className="mt-2 text-sm leading-5 text-gray-500">
                {item.description}
              </p>

              <p className="mt-4 text-xs font-semibold text-[#302B85]">
                {item.status}
              </p>
            </a>
          ))}
        </div>

        <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-center gap-2 text-emerald-800">
            <ShieldCheck size={19} />
            <h3 className="font-semibold">Admin access verified</h3>
          </div>
          <p className="mt-2 text-sm text-emerald-700">
            Your administrator account has successfully passed
            server-side access verification.
          </p>
        </div>
      </div>
    </main>
  );
}
