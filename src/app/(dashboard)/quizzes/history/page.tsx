
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Target,
  TrendingUp,
} from "lucide-react";

type QuizHistoryItem = {
  id: string;
  quiz_id: string;
  score: number;
  total_questions: number;
  percentage: number;
  completed_at: string | null;
  created_at: string;
  quiz_title: string;
  document_id: string | null;
};

export default function QuizHistoryPage() {
  const router = useRouter();

  const [history, setHistory] = useState<QuizHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadHistory() {
      try {
        const response = await fetch("/api/quizzes/history");
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || "Unable to load quiz history.");
        }

        setHistory(data.history ?? []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    loadHistory();
  }, []);

  const totalAttempts = history.length;

  const averageScore =
    totalAttempts > 0
      ? Math.round(
          history.reduce((sum, item) => sum + item.percentage, 0) /
            totalAttempts
        )
      : 0;

  const bestScore =
    totalAttempts > 0
      ? Math.max(...history.map((item) => item.percentage))
      : 0;

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function getScoreStyle(score: number) {
    if (score >= 70) {
      return "bg-emerald-50 text-emerald-700";
    }

    if (score >= 50) {
      return "bg-amber-50 text-amber-700";
    }

    return "bg-red-50 text-red-600";
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-violet-600" size={30} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 pb-12">
      <button
        onClick={() => router.push("/quizzes")}
        className="flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-violet-600"
      >
        <ArrowLeft size={17} />
        Back to quizzes
      </button>

      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-violet-600">
          <TrendingUp size={16} />
          Your learning progress
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Quiz History
        </h1>

        <p className="mt-2 text-sm leading-6 text-slate-500 sm:text-base">
          Track your performance and see how much you are improving.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <ClipboardList size={20} />
          </div>

          <p className="text-2xl font-bold text-slate-900">
            {totalAttempts}
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Quizzes completed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Target size={20} />
          </div>

          <p className="text-2xl font-bold text-slate-900">
            {averageScore}%
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Average score
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Award size={20} />
          </div>

          <p className="text-2xl font-bold text-slate-900">
            {bestScore}%
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Best score
          </p>
        </div>
      </div>

      <div>
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-slate-900">
            Previous attempts
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Your completed quizzes, from newest to oldest.
          </p>
        </div>

        {history.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <BookOpen
              className="mx-auto mb-4 text-slate-400"
              size={36}
            />

            <h3 className="font-semibold text-slate-900">
              No quiz attempts yet
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
              Once you complete a quiz, your results and performance
              will appear here.
            </p>

            <button
              onClick={() => router.push("/quizzes")}
              className="mt-5 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
            >
              Explore quizzes
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-violet-200 hover:shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <ClipboardList size={21} />
                  </div>

                  <div className="min-w-0">
                    <h3 className="break-words font-semibold text-slate-900">
                      {item.quiz_title}
                    </h3>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>
                        {formatDate(
                          item.completed_at || item.created_at
                        )}
                      </span>

                      <span>
                        {item.score} of {item.total_questions} correct
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div
                    className={`rounded-full px-3 py-1.5 text-sm font-semibold ${getScoreStyle(
                      item.percentage
                    )}`}
                  >
                    {item.percentage}%
                  </div>

                  <button
                    onClick={() =>
                      router.push(`/quizzes/${item.quiz_id}`)
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
                  >
                    Practise again
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {totalAttempts > 0 && (
        <div className="flex items-start gap-3 rounded-xl bg-violet-50 p-4">
          <CheckCircle2
            size={19}
            className="mt-0.5 shrink-0 text-violet-600"
          />

          <p className="text-sm leading-6 text-slate-600">
            Every completed attempt contributes to your learning
            history. Keep practising to strengthen your understanding.
          </p>
        </div>
      )}
    </div>
  );
}
