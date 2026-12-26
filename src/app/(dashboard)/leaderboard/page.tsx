
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  Trophy,
  Crown,
  Medal,
  Zap,
  Target,
  Layers3,
  Gamepad2,
  BookOpen,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import WeeklyResetCountdown from "@/components/leaderboard/weekly-reset-countdown";

import { createClient } from "@/lib/supabase/server";

type LeaderboardRow = {
  leaderboard_rank: number;
  display_name: string;
  weekly_xp: number;
  is_current_user: boolean;
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en").format(value);
}

function getNextWeeklyReset() {
  const now = new Date();

  // Get today's calendar date in Lagos.
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = Number(
    parts.find((part) => part.type === "year")?.value
  );

  const month = Number(
    parts.find((part) => part.type === "month")?.value
  );

  const day = Number(
    parts.find((part) => part.type === "day")?.value
  );

  const weekday = new Date(
    Date.UTC(year, month - 1, day)
  ).getUTCDay();

  // Monday is the next weekly reset.
  const daysUntilMonday = (8 - weekday) % 7 || 7;

  // Lagos uses UTC+1 throughout the year.
  const resetTimestamp = Date.UTC(
    year,
    month - 1,
    day + daysUntilMonday,
    -1
  );

  return new Date(resetTimestamp).toISOString();
}

function LoadingLeaderboard() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
      <p className="text-sm text-gray-500">
        Loading your leaderboard...
      </p>
    </div>
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={<LoadingLeaderboard />}>
      <LeaderboardContent />
    </Suspense>
  );
}

async function LeaderboardContent() {
  await connection();

  const nextResetAt = getNextWeeklyReset();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data, error } = await supabase.rpc(
    "get_weekly_leaderboard",
    { p_limit: 50 }
  );

  const leaderboard = (data || []) as LeaderboardRow[];

  const currentUser = leaderboard.find(
    (student) => student.is_current_user
  );

  const leader = leaderboard[0];

  const weeklyXP = Number(currentUser?.weekly_xp || 0);
  const leaderXP = Number(leader?.weekly_xp || 0);

  const currentRank = currentUser
    ? Number(currentUser.leaderboard_rank)
    : null;

  const xpGap = Math.max(0, leaderXP - weeklyXP);

  const name =
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "Student";

  const firstName = name.trim().split(/\s+/)[0];

  const activities = [
    {
      title: "Correct quiz answer",
      xp: "+3 XP",
      description: "Answer a new quiz question correctly.",
      icon: Target,
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      title: "Complete a quiz",
      xp: "+5 XP",
      description: "Finish your quiz for the first time.",
      icon: BookOpen,
      color: "bg-indigo-50 text-[#302B85]",
    },
    {
      title: "Know a flashcard",
      xp: "+2 XP",
      description: "Recall a flashcard successfully for the first time.",
      icon: Layers3,
      color: "bg-blue-50 text-blue-700",
    },
    {
      title: "Correct Arena answer",
      xp: "+3 XP",
      description: "Answer an Arena question correctly.",
      icon: Gamepad2,
      color: "bg-violet-50 text-violet-700",
    },
    {
      title: "Complete an Arena match",
      xp: "+5 XP",
      description: "Finish an Arena match.",
      icon: Trophy,
      color: "bg-amber-50 text-amber-700",
    },
  ];

  return (
    <main className="min-h-screen bg-[#FAFAFC] text-gray-900">
      <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-gray-200 bg-white/95 px-5 backdrop-blur sm:px-8">
        <div>
          <p className="text-sm font-medium text-gray-800">
            Learning community
          </p>
          <p className="text-xs text-gray-400">
            Weekly student rankings
          </p>
        </div>

        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#302B85]/10 text-xs font-bold text-[#302B85]">
          {firstName.slice(0, 2).toUpperCase()}
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
        <section className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
            <Trophy size={14} />
            Weekly leaderboard
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Learn. Compete. Climb.
          </h1>

          <p className="mt-2 text-sm text-gray-500 sm:text-base">
            Every verified learning achievement brings you closer
            to the top.
          </p>
        </section>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            We couldn't load the leaderboard right now. Please
            refresh the page and try again.
          </div>
        )}

        {/* Personal weekly performance */}
        <section className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-500">
                Your weekly XP
              </p>
              <Zap className="text-[#302B85]" size={20} />
            </div>

            <p className="mt-5 text-3xl font-bold">
              {formatNumber(weeklyXP)}
              <span className="ml-2 text-sm font-medium text-gray-400">
                XP
              </span>
            </p>

            <p className="mt-1 text-xs text-gray-400">
              XP earned this week
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-500">
                Your position
              </p>
              <Trophy className="text-amber-500" size={20} />
            </div>

            <p className="mt-5 text-3xl font-bold">
              {currentRank ? `#${currentRank}` : "—"}
            </p>

            <p className="mt-1 text-xs text-gray-400">
              {currentRank
                ? "Your current weekly rank"
                : "Earn XP to enter the rankings"}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-500">
                XP to the top
              </p>
              <Target className="text-emerald-600" size={20} />
            </div>

            <p className="mt-5 text-3xl font-bold">
              {formatNumber(xpGap)}
              <span className="ml-2 text-sm font-medium text-gray-400">
                XP
              </span>
            </p>

            <p className="mt-1 text-xs text-gray-400">
              {currentRank === 1
                ? "You're currently leading!"
                : "Difference from the current leader"}
            </p>
          </div>
        </section>

        {/* Weekly prize */}
        <section className="mb-8 overflow-hidden rounded-2xl bg-gradient-to-r from-[#302B85] to-[#5148B8] p-6 text-white sm:p-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">
                <Crown size={14} />
                Weekly champion reward
              </div>

              <h2 className="text-2xl font-bold sm:text-3xl">
                Win ₦2,000
              </h2>

              <p className="mt-2 max-w-lg text-sm leading-6 text-indigo-100">
                Finish the week at the top of the leaderboard
                to become this week's BRINLO champion.
              </p>
            </div>

            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Trophy size={42} />
            </div>
          </div>

<WeeklyResetCountdown nextResetAt={nextResetAt} />

          <div className="mt-6 border-t border-white/20 pt-4">
            <p className="text-xs text-indigo-100">
              Weekly rankings reset every Monday at 12:00 AM
              West Africa Time. Prize eligibility and payment
              are subject to verification.
            </p>
          </div>
        </section>

        {/* Leaderboard */}
        <section className="mb-8 rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-gray-900">
                Top learners
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                See who's leading this week.
              </p>
            </div>

            <Trophy className="text-amber-500" size={22} />
          </div>

          {leaderboard.length > 0 ? (
            <div className="space-y-2">
              {leaderboard.map((student, index) => {
                const rank = Number(student.leaderboard_rank);

                return (
                  <div
                    key={`${rank}-${student.display_name}-${index}`}
                    className={`flex items-center gap-3 rounded-xl p-3 sm:p-4 ${
                      student.is_current_user
                        ? "border border-[#302B85]/20 bg-[#302B85]/5"
                        : "border border-transparent bg-gray-50"
                    }`}
                  >
                    <div className="flex w-8 shrink-0 justify-center">
                      {rank === 1 ? (
                        <Crown
                          className="text-amber-500"
                          size={21}
                        />
                      ) : rank === 2 ? (
                        <Medal
                          className="text-gray-400"
                          size={21}
                        />
                      ) : rank === 3 ? (
                        <Medal
                          className="text-amber-700"
                          size={21}
                        />
                      ) : (
                        <span className="text-sm font-semibold text-gray-400">
                          {rank}
                        </span>
                      )}
                    </div>

                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#302B85]/10 text-xs font-bold text-[#302B85]">
                      {student.display_name
                        .split(/\s+/)
                        .map((part) => part[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-800">
                        {student.display_name}
                        {student.is_current_user && (
                          <span className="ml-2 text-xs font-semibold text-[#302B85]">
                            You
                          </span>
                        )}
                      </p>
                    </div>

                    <p className="shrink-0 text-sm font-bold text-gray-900">
                      {formatNumber(Number(student.weekly_xp))} XP
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center">
              <Trophy
                size={32}
                className="mx-auto text-gray-300"
              />
              <p className="mt-3 text-sm font-semibold text-gray-700">
                No rankings yet
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Complete learning activities to appear here.
              </p>
            </div>
          )}
        </section>

        {/* How to climb */}
        <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="mb-6">
            <div className="mb-2 flex items-center gap-2 text-[#302B85]">
              <Sparkles size={18} />
              <span className="text-xs font-semibold uppercase tracking-wider">
                Your next move
              </span>
            </div>

            <h2 className="text-lg font-bold text-gray-900">
              How to climb this week
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              Focus on learning activities that earn verified XP.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activities.map((activity) => (
              <div
                key={activity.title}
                className="flex items-center gap-3 rounded-xl border border-gray-100 p-4"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${activity.color}`}
                >
                  <activity.icon size={19} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-800">
                    {activity.title}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-gray-500">
                    {activity.description}
                  </p>
                </div>

                <span className="shrink-0 text-xs font-bold text-emerald-700">
                  {activity.xp}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-5 rounded-lg bg-gray-50 p-3 text-xs leading-5 text-gray-500">
            XP is awarded for eligible learning achievements.
            Repeating an already rewarded activity does not
            automatically earn XP again.
          </p>
        </section>

        <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-gray-200 pt-6 text-xs text-gray-400 sm:flex-row">
          <span>© 2026 BRINLO. Learn smarter. Achieve more.</span>
          <span className="inline-flex items-center gap-1">
            <Zap size={13} />
            Every lesson moves you forward.
          </span>
        </footer>
      </div>
    </main>
  );
}
