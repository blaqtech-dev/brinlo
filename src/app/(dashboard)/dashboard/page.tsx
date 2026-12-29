
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import NotificationBell from "@/components/notifications/notification-bell";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  FileText,
  Layers3,
  LayoutDashboard,
  MessageSquareText,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";

type ActivityItem = {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  href: string;
  type: "pdf" | "notes" | "flashcard" | "quiz";
};

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

function formatNumber(value: number) {
  return new Intl.NumberFormat().format(value);
}

function getInitials(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function getStatusLabel(status: string) {
  const labels: Record<string, string> = {
    completed: "Completed",
    processed: "Processed",
    processing: "Processing",
    pending: "Pending",
    awaiting_reading: "Awaiting reading",
    needs_review: "Needs review",
    failed: "Failed",
  };

  return labels[status] || status.replaceAll("_", " ");
}

function getStatusStyle(status: string) {
  if (["completed", "processed"].includes(status)) {
    return "bg-emerald-50 text-emerald-700";
  }

  if (["failed", "needs_review"].includes(status)) {
    return "bg-amber-50 text-amber-700";
  }

  return "bg-gray-100 text-gray-600";
}

function LoadingDashboard() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
      <p className="text-sm text-gray-500">
        Loading your BRINLO workspace...
      </p>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingDashboard />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
    await connection();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const sinceISO = since.toISOString();

 const [
  documentsResult,
  notesResult,
  collectionsResult,
  flashcardsResult,
  decksResult,
  quizzesResult,
  attemptsResult,
  prizeClaimResult,
  leaderboardResult,
  weeklyBreakdownResult,
  activityDocumentsResult,
  activityNotesResult,
  activityDecksResult,
  activityQuizzesResult,
  activityAttemptsResult,
] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, processing_status, created_at, page_count", {
        count: "exact",
      })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("note_files")
      .select(
        "id, collection_id, original_name, processing_status, created_at",
        { count: "exact" }
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("note_collections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),

    supabase
      .from("flashcards")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),

    supabase
      .from("flashcard_decks")
      .select("id, title, created_at", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("quizzes")
      .select("id, title, created_at", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("quiz_attempts")
      .select("id, score, total_questions, completed_at, created_at")
      .eq("user_id", user.id)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false }),

          supabase
      .from("weekly_prize_claims")
      .select(
        "id, week_start, week_end, weekly_xp, prize_amount_kobo, claim_deadline"
      )
      .eq("winner_user_id", user.id)
      .eq("status", "awaiting_claim")
      .gt("claim_deadline", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),

          supabase.rpc("get_weekly_leaderboard", {
      p_limit: 50,
    }),

    supabase.rpc("get_weekly_xp_breakdown"),

  
    supabase
      .from("documents")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", sinceISO),

    supabase
      .from("note_files")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", sinceISO),

    supabase
      .from("flashcard_decks")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", sinceISO),

    supabase
      .from("quizzes")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", sinceISO),

    supabase
      .from("quiz_attempts")
      .select("created_at")
      .eq("user_id", user.id)
      .not("completed_at", "is", null)
      .gte("created_at", sinceISO),
  ]);

  const documents = documentsResult.data || [];
  const noteFiles = notesResult.data || [];
  const decks = decksResult.data || [];
  const quizzes = quizzesResult.data || [];
  const attempts = attemptsResult.data || [];
const pendingPrizeClaim = prizeClaimResult.data;

const weeklyBreakdown = weeklyBreakdownResult.data?.[0] || {
  quiz_xp: 0,
  flashcard_xp: 0,
  arena_xp: 0,
};



type WeeklyLeaderboardEntry = {
  rank: number;
  weekly_xp: number;
  is_current_user: boolean;
};

const leaderboard = (leaderboardResult.data || []) as WeeklyLeaderboardEntry[];

const currentWeeklyStanding = leaderboard.find(
  (entry: WeeklyLeaderboardEntry) => entry.is_current_user
);

const weeklyXP = currentWeeklyStanding?.weekly_xp || 0;
const weeklyRank = currentWeeklyStanding?.rank || null;
const weeklyXPGoal = 100;
const weeklyXPProgress = Math.min(
  (weeklyXP / weeklyXPGoal) * 100,
  100
);
  const pdfCount = documentsResult.count || 0;
  const noteFileCount = notesResult.count || 0;
  const collectionCount = collectionsResult.count || 0;
  const flashcardCount = flashcardsResult.count || 0;
  const deckCount = decksResult.count || 0;
  const quizCount = quizzesResult.count || 0;

  const completedAttempts = attempts.filter(
    (attempt) => attempt.total_questions > 0
  );

  const averageScore =
    completedAttempts.length > 0
      ? Math.round(
          completedAttempts.reduce(
            (total, attempt) =>
              total +
              (attempt.score / attempt.total_questions) * 100,
            0
          ) / completedAttempts.length
        )
      : 0;

  const latestAttempt = completedAttempts[0];

  const recentActivity: ActivityItem[] = [
    ...documents.map((document) => ({
      id: `pdf-${document.id}`,
      title: document.title,
      description: "PDF added to your library",
      createdAt: document.created_at,
      href: "/library",
      type: "pdf" as const,
    })),

    ...noteFiles.map((file) => ({
      id: `note-${file.id}`,
      title: file.original_name,
      description: "Study note uploaded",
      createdAt: file.created_at,
      href: `/notes/${file.collection_id}`,
      type: "notes" as const,
    })),

    ...decks.map((deck) => ({
      id: `deck-${deck.id}`,
      title: deck.title,
      description: "Flashcard deck created",
      createdAt: deck.created_at,
      href: "/flashcards",
      type: "flashcard" as const,
    })),

    ...quizzes.map((quiz) => ({
      id: `quiz-${quiz.id}`,
      title: quiz.title,
      description: "Quiz created",
      createdAt: quiz.created_at,
      href: "/quizzes",
      type: "quiz" as const,
    })),
  ]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime()
    )
    .slice(0, 6);

  const activityDates = [
    ...(activityDocumentsResult.data || []),
    ...(activityNotesResult.data || []),
    ...(activityDecksResult.data || []),
    ...(activityQuizzesResult.data || []),
    ...(activityAttemptsResult.data || []),
  ].map((item) => new Date(item.created_at).toDateString());

  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(since);
    date.setDate(since.getDate() + index);

    const count = activityDates.filter(
      (activityDate) => activityDate === date.toDateString()
    ).length;

    return {
      label: date.toLocaleDateString("en", { weekday: "short" }),
      date: date.getDate(),
      count,
    };
  });

  const maxActivity = Math.max(
    1,
    ...activityDays.map((day) => day.count)
  );

  const firstName =
    user.user_metadata?.full_name?.split(" ")[0] ||
    user.email?.split("@")[0] ||
    "Student";

  const stats = [
    {
      label: "PDF documents",
      value: pdfCount,
      detail: "In your library",
      icon: FileText,
      iconStyle: "bg-indigo-50 text-[#302B85]",
    },
    {
      label: "AI Notes files",
      value: noteFileCount,
      detail: `${collectionCount} note collections`,
      icon: MessageSquareText,
      iconStyle: "bg-violet-50 text-violet-700",
    },
    {
      label: "Flashcards created",
      value: flashcardCount,
      detail: `${deckCount} flashcard decks`,
      icon: Layers3,
      iconStyle: "bg-blue-50 text-blue-700",
    },
    {
      label: "Quizzes completed",
      value: completedAttempts.length,
      detail: `${quizCount} quizzes created`,
      icon: BrainCircuit,
      iconStyle: "bg-emerald-50 text-emerald-700",
    },
  ];

  const shortcuts = [
    {
      title: "AI Tutor",
      description: "Learn from your PDF materials.",
    href: "/library",
      icon: BrainCircuit,
      color: "bg-indigo-50 text-[#302B85]",
    },
    {
      title: "AI Notes",
      description: "Understand your handwritten notes.",
      href: "/notes",
      icon: MessageSquareText,
      color: "bg-violet-50 text-violet-700",
    },
    {
      title: "Flashcards",
      description: "Practise and remember key concepts.",
      href: "/flashcards",
      icon: Layers3,
      color: "bg-blue-50 text-blue-700",
    },
    {
      title: "Quizzes",
      description: "Test what you have learned.",
      href: "/quizzes",
      icon: Target,
      color: "bg-emerald-50 text-emerald-700",
    },
  ];

  function ActivityIcon({ type }: { type: ActivityItem["type"] }) {
    const iconClass = "h-4 w-4";

    if (type === "notes") return <MessageSquareText className={iconClass} />;
    if (type === "flashcard") return <Layers3 className={iconClass} />;
    if (type === "quiz") return <BrainCircuit className={iconClass} />;

    return <FileText className={iconClass} />;
  }

return (
  <main className="min-h-screen bg-[#FAFAFC] text-gray-900">
    {/* Main workspace */}
    <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-gray-200 bg-white/95 px-5 backdrop-blur sm:px-8">
            <div className="flex items-center gap-2 md:hidden">
              <Link href='/'>
              <BookOpen className="text-[#302B85]" size={24} />
              <span className="text-xl font-bold text-[#302B85]">
                BRINLO
              </span>
              </Link>
            </div>

            <div className="hidden md:block">
              <p className="text-sm font-medium text-gray-800">
                Learning workspace
              </p>
              <p className="text-xs text-gray-400">
                Your personal learning overview
              </p>
            </div>

            <div className="flex items-center gap-3">
                <NotificationBell />

              <Link
                href="/library"
                className="inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b]"
              >
                <Plus size={17} />
                <span className="hidden sm:inline">Upload PDF</span>
                <span className="sm:hidden">Upload</span>
              </Link>

              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#302B85]/10 text-xs font-bold text-[#302B85]">
                {getInitials(firstName)}
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
            {/* Welcome */}
            <section className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
                  <Sparkles size={14} />
                  Your learning studio
                </div>

                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Welcome back, {firstName}
                </h1>

                <p className="mt-2 text-sm text-gray-500 sm:text-base">
                  Keep building your knowledge, one study session at a time.
                </p>
              </div>

              <Link
                href="/library"
                className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-[#302B85] hover:underline"
              >
                Go to my library
                <ArrowUpRight size={16} />
              </Link>
            </section>

            {pendingPrizeClaim && (
  <section className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
      Weekly reward waiting for you
    </p>

    <h2 className="mt-2 text-xl font-bold text-gray-900">
      Congratulations! You won ₦
      {formatNumber(Math.round(pendingPrizeClaim.prize_amount_kobo / 100))}
    </h2>

    <p className="mt-2 text-sm text-gray-600">
      You earned {formatNumber(pendingPrizeClaim.weekly_xp)} XP.
      Submit your bank details before{" "}
      {new Date(pendingPrizeClaim.claim_deadline).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos",
      })}.
    </p>

    <Link
      href="/prize-claim"
      className="mt-4 inline-flex items-center rounded-lg bg-[#302B85] px-5 py-3 text-sm font-semibold text-white hover:bg-[#25216b]"
    >
      Claim your prize →
    </Link>
  </section>
)}


<div className="mb-6 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 p-5 sm:p-6">
  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-700">
        <TrendingUp className="h-4 w-4" />
        Your weekly progress
      </div>

      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-3xl font-bold text-gray-900">
          {formatNumber(weeklyXP)}
        </span>
        <span className="text-sm text-gray-600">XP earned this week</span>
      </div>

      <div className="mt-5">
  <div className="mb-2 flex items-center justify-between">
    <span className="text-xs font-semibold text-gray-600">
      Weekly XP goal
    </span>
    <span className="text-xs font-bold text-indigo-700">
      {Math.round(weeklyXPProgress)}% · {weeklyXP}/{weeklyXPGoal} XP
    </span>
  </div>

  <div
    className="h-2.5 overflow-hidden rounded-full bg-white"
    role="progressbar"
    aria-valuenow={Math.round(weeklyXPProgress)}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-label="Weekly XP goal progress"
  >
    <div
      className="h-full rounded-full bg-indigo-600 transition-all duration-700"
      style={{ width: `${weeklyXPProgress}%` }}
    />
  </div>

  <p className="mt-2 text-xs text-gray-500">
    {weeklyXP >= weeklyXPGoal
      ? "Weekly goal achieved! Keep learning."
      : `${weeklyXPGoal - weeklyXP} XP left to reach your weekly goal.`}
  </p>
</div>



      <p className="mt-2 text-sm text-gray-600">
        {weeklyRank
          ? `You're currently ranked #${weeklyRank} on the leaderboard.`
          : "Start learning to earn XP and appear on the leaderboard."}
      </p>
    </div>

    <Link
      href="/leaderboard"
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800"
    >
      View leaderboard
      <ArrowRight className="h-4 w-4" />
    </Link>
  </div>

  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
    <div className="rounded-xl border border-white bg-white/80 p-4">
      <p className="text-sm font-medium text-gray-500">Quizzes</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">
        {formatNumber(weeklyBreakdown.quiz_xp)}
        <span className="ml-1 text-xs font-medium text-gray-400">XP</span>
      </p>
    </div>

    <div className="rounded-xl border border-white bg-white/80 p-4">
      <p className="text-sm font-medium text-gray-500">Flashcards</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">
        {formatNumber(weeklyBreakdown.flashcard_xp)}
        <span className="ml-1 text-xs font-medium text-gray-400">XP</span>
      </p>
    </div>

    <div className="rounded-xl border border-white bg-white/80 p-4">
      <p className="text-sm font-medium text-gray-500">Game Arena</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">
        {formatNumber(weeklyBreakdown.arena_xp)}
        <span className="ml-1 text-xs font-medium text-gray-400">XP</span>
      </p>
    </div>
  </div>
</div>


            {/* Stats */}
            <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-gray-300"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-500">
                      {stat.label}
                    </span>
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${stat.iconStyle}`}>
                      <stat.icon size={19} />
                    </div>
                  </div>

                  <p className="mt-5 text-3xl font-bold tracking-tight text-gray-900">
                    {formatNumber(stat.value)}
                  </p>

                  <p className="mt-1 text-xs text-gray-400">
                    {stat.detail}
                  </p>
                </div>
              ))}
            </section>

            {/* Performance and activity */}
            <section className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-xl border border-gray-200 bg-white p-6 lg:col-span-2">
                <div className="mb-7 flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-gray-900">
                      Learning activity
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Your recorded learning activity over the last 7 days.
                    </p>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-[#302B85]">
                    <Activity size={18} />
                  </div>
                </div>

                <div className="flex h-44 items-end justify-between gap-3 border-b border-gray-100 pb-3">
                  {activityDays.map((day, index) => {
                    const height =
                      day.count === 0
                        ? 4
                        : Math.max(12, (day.count / maxActivity) * 100);

                    return (
                      <div
                        key={`${day.label}-${index}`}
                        className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                      >
                        <span className="text-xs font-medium text-gray-500">
                          {day.count > 0 ? day.count : ""}
                        </span>
                        <div
                          className="w-full max-w-10 rounded-t-md bg-[#302B85] transition-all"
                          style={{ height: `${height}%` }}
                          title={`${day.count} activities`}
                        />
                        <span className="text-xs text-gray-400">
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <p className="mt-4 text-xs text-gray-400">
                  Activity includes uploaded PDFs, notes, flashcard decks,
                  quizzes and completed quiz attempts.
                </p>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-gray-900">
                      Quiz performance
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Your completed attempts
                    </p>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Target size={18} />
                  </div>
                </div>

                <div className="mb-5">
                  <p className="text-4xl font-bold tracking-tight text-gray-900">
                    {averageScore}%
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Average score
                  </p>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${averageScore}%` }}
                  />
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-5">
                  <div>
                    <p className="text-xl font-bold text-gray-900">
                      {completedAttempts.length}
                    </p>
                    <p className="text-xs text-gray-400">
                      Completed attempts
                    </p>
                  </div>

                  <Link
                    href="/quizzes"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#302B85] hover:underline"
                  >
                    View quizzes
                    <ArrowRight size={15} />
                  </Link>
                </div>

                {latestAttempt && (
                  <div className="mt-5 rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-400">
                      Latest completed attempt
                    </p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-800">
                        {latestAttempt.score}/{latestAttempt.total_questions} correct
                      </span>
                      <span className="text-sm font-bold text-emerald-700">
                        {Math.round(
                          (latestAttempt.score /
                            latestAttempt.total_questions) *
                            100
                        )}
                        %
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Quick access */}
            <section className="mb-8">
              <div className="mb-4">
                <h2 className="font-bold text-gray-900">Your study tools</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Jump straight into the tools you need.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {shortcuts.map((shortcut) => (
                  <Link
                    key={shortcut.title}
                    href={shortcut.href}
                    className="group rounded-xl border border-gray-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#302B85]/30 hover:shadow-sm"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${shortcut.color}`}>
                        <shortcut.icon size={21} />
                      </div>
                      <ArrowUpRight
                        size={17}
                        className="text-gray-300 transition group-hover:text-[#302B85]"
                      />
                    </div>

                    <h3 className="font-semibold text-gray-900">
                      {shortcut.title}
                    </h3>
                    <p className="mt-1 text-sm leading-5 text-gray-500">
                      {shortcut.description}
                    </p>
                  </Link>
                ))}
              </div>
            </section>

            {/* Recent documents and activity */}
            <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-gray-900">
                      Recently uploaded PDFs
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      Your latest study materials.
                    </p>
                  </div>

                  <Link
                    href="/library"
                    className="text-sm font-semibold text-[#302B85] hover:underline"
                  >
                    View all
                  </Link>
                </div>

                {documents.length > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {documents.slice(0, 5).map((document) => (
                      <div
                        key={document.id}
                        className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                          <FileText size={19} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {document.title}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            {document.page_count ?? "—"} pages ·{" "}
                            {formatDate(document.created_at)}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${getStatusStyle(document.processing_status)}`}
                        >
                          {getStatusLabel(document.processing_status)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-10 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-50 text-gray-400">
                      <Upload size={21} />
                    </div>
                    <p className="text-sm font-semibold text-gray-800">
                      No PDFs uploaded yet
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      Upload your first study material to get started.
                    </p>
                    <Link
                      href="/library"
                      className="mt-4 text-sm font-semibold text-[#302B85] hover:underline"
                    >
                      Upload a PDF
                    </Link>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-gray-900">
                      Recent activity
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      A record of your latest learning actions.
                    </p>
                  </div>
                  <Clock3 size={19} className="text-gray-400" />
                </div>

                {recentActivity.length > 0 ? (
                  <div className="divide-y divide-gray-100">
                    {recentActivity.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-[#302B85]">
                          <ActivityIcon type={item.type} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {item.title}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            {item.description}
                          </p>
                        </div>

                        <span className="shrink-0 text-xs text-gray-400">
                          {formatDate(item.createdAt)}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center py-10 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-50 text-gray-400">
                      <Activity size={21} />
                    </div>
                    <p className="text-sm font-semibold text-gray-800">
                      Nothing here yet
                    </p>
                    <p className="mt-1 max-w-xs text-xs leading-5 text-gray-400">
                      Your uploads and learning activities will appear here.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Notes summary */}
            <section className="mt-5 rounded-xl border border-gray-200 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                    <MessageSquareText size={21} />
                  </div>
                  <div>
                    <h2 className="font-bold text-gray-900">
                      Your AI Notes workspace
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {noteFileCount} uploaded note files across{" "}
                      {collectionCount} collections.
                    </p>
                  </div>
                </div>

                <Link
                  href="/notes"
                  className="inline-flex w-fit items-center gap-2 rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-[#302B85] hover:text-[#302B85]"
                >
                  Open AI Notes
                  <ArrowRight size={16} />
                </Link>
              </div>
            </section>

            {/* Footer */}
            <footer className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-gray-200 pt-6 text-xs text-gray-400 sm:flex-row">
              <span>© 2026 BRINLO. Learn smarter. Achieve more.</span>
              <span className="inline-flex items-center gap-1">
                <TrendingUp size={13} />
                Keep making progress.
              </span>
            </footer>
                  </div>
        </section>
    </main>
  );
}
