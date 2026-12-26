
import Link from "next/link";
import {
  Check,
  X,
  Sparkles,
  Crown,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  FileText,
  Gamepad2,
  Users,
  Layers3,
  Trophy,
  ShieldCheck,
  Zap,
  CheckCircle2
} from "lucide-react";
import UpgradeButton from "@/components/pricing/upgrade-button";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const instant = false;
const plans = [
  {
    name: "Free",
    description: "Everything you need to get started with smarter learning.",
    price: "₦0",
    period: "Forever",
    featured: false,
    features: [
      "3 PDF uploads",
      "5 AI Tutor questions per day",
      "5 AI Notes questions per day",
      "1 Game Arena hosted per month",
      "2 Study Rooms hosted per month",
      "Access to flashcards and quizzes",
      "Join unlimited Study Rooms and games",
      "Access to weekly leaderboard",
    ],
  },
  {
    name: "BRINLO Pro",
    description: "More learning power, more freedom, fewer limits.",
    price: "₦2,500",
    period: "per month",
    featured: true,
    features: [
      "50 PDF uploads",
      "100 AI Tutor questions per day",
      "100 AI Notes questions per day",
      "Unlimited Game Arena hosting",
      "Unlimited Study Rooms hosting",
      "Access to flashcards and quizzes",
      "Unlimited Study Room and game participation",
      "Access to weekly leaderboard",
    ],
  },
];

const comparisons = [
  {
    category: "Learning",
    features: [
      { name: "PDF uploads", free: "3 total", pro: "50 total" },
      { name: "AI Tutor", free: "5 questions/day", pro: "100 questions/day" },
      { name: "AI Notes", free: "5 questions/day", pro: "100 questions/day" },
      { name: "Flashcards", free: "Available", pro: "Available" },
      { name: "Quizzes", free: "Available", pro: "Available" },
    ],
  },
  {
    category: "Community & Multiplayer",
    features: [
      { name: "Host Game Arena games", free: "1/month", pro: "Unlimited" },
      { name: "Host Study Rooms", free: "2/month", pro: "Unlimited" },
      { name: "Join games and rooms", free: "Unlimited", pro: "Unlimited" },
      { name: "Weekly leaderboard", free: "Included", pro: "Included" },
    ],
  },
];

function CheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-6 text-gray-600">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
        <Check size={13} strokeWidth={3} />
      </span>
      <span>{children}</span>
    </li>
  );
}

export default async function Page() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isPro = false;
  let cancelAtPeriodEnd = false;
  let proExpiry: string | null = null;
  let planStatusUnavailable = false;

  if (user) {
    const { data: subscription, error } = await supabase
      .from("user_subscriptions")
      .select("status, current_period_end, cancel_at_period_end")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Could not check subscription:", error);
      planStatusUnavailable = true;
    } else if (
      subscription?.status === "active" &&
      new Date(subscription.current_period_end).getTime() > Date.now()
    ) {
      isPro = true;
      cancelAtPeriodEnd = subscription.cancel_at_period_end;

      proExpiry = new Intl.DateTimeFormat("en-NG", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Lagos",
      }).format(new Date(subscription.current_period_end));
    }
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-gray-200 bg-white">
        <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-violet-100/60 blur-3xl" />
        <div className="pointer-events-none absolute -right-32 top-10 h-80 w-80 rounded-full bg-indigo-100/60 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 sm:py-20">
          <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-[#302B85]/10 bg-[#302B85]/5 px-4 py-2 text-xs font-semibold text-[#302B85]">
            <Sparkles size={14} />
            SIMPLE, FLEXIBLE PRICING
          </div>

          <h1 className="mx-auto max-w-3xl text-3xl font-bold tracking-tight text-gray-950 sm:text-5xl">
            Learn smarter.
            <span className="block bg-gradient-to-r from-[#302B85] to-violet-500 bg-clip-text text-transparent">
              Go further with BRINLO.
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-gray-500 sm:text-base">
            Start your learning journey for free. Upgrade to BRINLO Pro
            when you're ready for more AI power and unlimited hosting.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-gray-500">
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-emerald-600" />
              No hidden fees
            </span>
            <span className="flex items-center gap-2">
              <Zap size={15} className="text-amber-500" />
              Learn at your pace
            </span>
            <span className="flex items-center gap-2">
              <Users size={15} className="text-[#302B85]" />
              Learn together
            </span>
          </div>
        </div>
      </section>

      {/* Pricing cards */}
      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-16">
        <div className="mb-9 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-gray-900">
            Choose your learning plan
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Start free. Upgrade whenever you're ready.
          </p>
        </div>

        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`relative flex flex-col rounded-3xl border p-6 pt-9 sm:p-8 sm:pt-10 ${
                plan.featured
                  ? "border-[#302B85] bg-white shadow-xl shadow-[#302B85]/10"
                  : "border-gray-200 bg-white shadow-sm"
              }`}
            >
              {plan.featured && (
                <div className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#302B85] px-4 py-1.5 text-[10px] font-bold tracking-wider text-white shadow-md">
                  MOST POPULAR
                </div>
              )}

              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                    plan.featured
                      ? "bg-[#302B85] text-white"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {plan.featured ? (
                    <Crown size={22} />
                  ) : (
                    <BookOpen size={22} />
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-gray-900">
                    {plan.name}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {plan.featured ? "For serious learners" : "For everyone"}
                  </p>
                </div>
              </div>

              <p className="mt-5 min-h-10 text-sm leading-6 text-gray-500">
                {plan.description}
              </p>

              <div className="mt-5 flex items-end gap-2">
                <span className="text-4xl font-bold tracking-tight text-gray-950">
                  {plan.price}
                </span>
                <span className="mb-1 text-sm text-gray-400">
                  {plan.period}
                </span>
              </div>

              <div className="my-7 h-px bg-gray-100" />

              <p className="mb-5 text-xs font-bold uppercase tracking-wider text-gray-400">
                What's included
              </p>

              <ul className="flex-1 space-y-4">
                {plan.features.map((feature) => (
                  <CheckItem key={feature}>{feature}</CheckItem>
                ))}
              </ul>
{plan.featured ? (
  <div className="mt-8">
    {isPro ? (
      <div>
        <button
          type="button"
          disabled
          className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-emerald-50 px-5 py-3.5 text-sm font-bold text-emerald-700"
        >
          <CheckCircle2 size={18} />
          You're on BRINLO Pro
        </button>

        <p className="mt-3 text-center text-xs leading-5 text-gray-500">
          {cancelAtPeriodEnd
            ? `Your Pro access remains active until ${proExpiry}.`
            : `Your Pro subscription is active until ${proExpiry}.`}
        </p>
      </div>
    ) : planStatusUnavailable ? (
      <button
        type="button"
        disabled
        className="w-full cursor-not-allowed rounded-xl bg-gray-100 px-5 py-3.5 text-sm font-semibold text-gray-500"
      >
        Unable to check subscription
      </button>
    ) : (
      <UpgradeButton />
    )}
  </div>
) : (
                <Link
                  href="/dashboard"
                  className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-sm font-semibold text-gray-700 transition hover:border-[#302B85] hover:text-[#302B85]"
                >
                  Continue with Free
                  <ArrowRight size={17} />
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Feature comparison */}
      <section className="border-y border-gray-200 bg-white">
        <div className="mx-auto max-w-5xl px-5 py-14 sm:px-8 sm:py-16">
          <div className="mb-9 text-center">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900">
              Compare the plans
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              See exactly what you get with each plan.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200">
            <div className="grid grid-cols-3 bg-gray-50 px-4 py-4 text-xs font-bold text-gray-500 sm:px-6">
              <span>FEATURE</span>
              <span className="text-center">FREE</span>
              <span className="text-center text-[#302B85]">PRO</span>
            </div>

            {comparisons.map((group) => (
              <div key={group.category}>
                <div className="border-t border-gray-100 bg-gray-50/70 px-4 py-3 text-xs font-bold text-gray-700 sm:px-6">
                  {group.category}
                </div>

                {group.features.map((feature) => (
                  <div
                    key={feature.name}
                    className="grid grid-cols-3 items-center gap-2 border-t border-gray-100 px-4 py-4 text-xs sm:px-6 sm:text-sm"
                  >
                    <span className="font-medium text-gray-700">
                      {feature.name}
                    </span>
                    <span className="text-center text-gray-500">
                      {feature.free}
                    </span>
                    <span className="text-center font-semibold text-[#302B85]">
                      {feature.pro}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ / reassurance */}
      <section className="mx-auto max-w-4xl px-5 py-16 sm:px-8">
        <div className="rounded-3xl bg-[#302B85] px-6 py-10 text-center text-white sm:px-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
            <BrainCircuit size={25} />
          </div>

          <h2 className="mt-5 text-2xl font-bold">
            Your learning journey starts here.
          </h2>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-indigo-100">
            Whether you choose Free or Pro, BRINLO gives you tools
            to understand better, study smarter and grow together.
          </p>

          <Link
            href="/dashboard"
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#302B85] transition hover:bg-indigo-50"
          >
            Back to dashboard
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>
    </main>
  );
}
