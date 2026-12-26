
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Trophy,
  Medal,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock3,
  ArrowLeft,
} from "lucide-react";

type PlayerResult = {
  player_id: string;
  user_id: string;
  name: string;
  score: number;
  completed: boolean;
  forfeited: boolean;
};

type QuestionResult = {
  id: string;
  question_order: number;
  question: string;
  options: unknown[];
  correct_option: number;
  explanation: string | null;
  selected_option: number | null;
  is_correct: boolean | null;
  timed_out: boolean;
};

type GameResults = {
  success: boolean;
  game: {
    id: string;
    room_code: string;
    question_count: number;
    status: string;
    started_at: string | null;
    ended_at: string | null;
  };
  leaderboard: PlayerResult[];
  questions: QuestionResult[];
};

function getOptionLabel(option: unknown) {
  if (typeof option === "string") return option;

  if (option && typeof option === "object" && "label" in option) {
    return String((option as { label: unknown }).label);
  }

  return String(option);
}

export default function ResultsClient({ gameId }: { gameId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [results, setResults] = useState<GameResults | null>(null);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;


async function loadResults() {
  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    if (active) {
      setError("Please log in to view your game results.");
      setLoading(false);
    }
    return;
  }

  if (active) {
    setCurrentUserId(authData.user.id);
  }

  const rpcResponse = (await supabase.rpc(
    "get_arena_game_results" as never,
    { p_game_id: gameId } as never
  )) as unknown as {
    data: unknown;
    error: { message: string } | null;
  };

  if (!active) return;

  if (rpcResponse.error) {
    setError(rpcResponse.error.message);
    setLoading(false);
    return;
  }

  setResults(rpcResponse.data as GameResults);
  setLoading(false);
}


    void loadResults();

    return () => {
      active = false;
    };
  }, [gameId, supabase]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC]">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#302B85]" />
          <p className="mt-3 text-sm text-gray-600">
            Loading final results...
          </p>
        </div>
      </main>
    );
  }

  if (error || !results) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900">
            Results unavailable
          </h1>
          <p className="mt-3 text-sm text-red-600">
            {error || "We could not retrieve the game results."}
          </p>
          <button
            onClick={() => router.back()}
            className="mt-6 rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white"
          >
            Go back
          </button>
        </div>
      </main>
    );
  }

  const leaderboard = results.leaderboard ?? [];
  const questions = results.questions ?? [];
  const myResult = leaderboard.find(
    (player) => player.user_id === currentUserId
  );
  const winner = leaderboard[0];

  const isTie =
    leaderboard.length > 1 &&
    winner &&
    leaderboard[1].score === winner.score;

  return (
    <main className="min-h-screen bg-[#FAFAFC] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <header className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F0EFFF]">
            <Trophy className="h-9 w-9 text-[#302B85]" />
          </div>

          <p className="mt-5 text-sm font-semibold tracking-wider text-[#302B85]">
            BRINLO GAME ARENA
          </p>

          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Game completed!
          </h1>

          <p className="mt-2 text-gray-600">
            Everyone has finished. Here are the final results.
          </p>
        </header>

        {winner && (
          <section className="mt-8 rounded-2xl border border-[#DEDDF8] bg-white p-6 text-center shadow-sm">
            <Medal className="mx-auto h-9 w-9 text-amber-500" />

            <p className="mt-3 text-sm font-medium text-gray-500">
              {isTie ? "Top players" : "Game winner"}
            </p>

            <h2 className="mt-1 text-2xl font-bold text-[#302B85]">
              {isTie
                ? `${winner.name} and others`
                : winner.name}
            </h2>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {winner.score}
              <span className="ml-2 text-sm font-medium text-gray-500">
                points
              </span>
            </p>
          </section>
        )}

        {myResult && (
          <section className="mt-5 rounded-2xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Your final score</p>
            <div className="mt-1 flex items-end justify-between">
              <h2 className="text-3xl font-bold text-[#302B85]">
                {myResult.score}
                <span className="ml-2 text-sm font-medium text-gray-500">
                  points
                </span>
              </h2>
              <span className="text-sm text-gray-500">
                {myResult.completed
                  ? "Completed"
                  : myResult.forfeited
                    ? "Forfeited"
                    : "Finished"}
              </span>
            </div>
          </section>
        )}

        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">
              Final leaderboard
            </h2>
            <span className="text-sm text-gray-500">
              {leaderboard.length} players
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {leaderboard.map((player, index) => {
              const isMe = player.user_id === currentUserId;

              return (
                <div
                  key={player.player_id}
                  className={`flex items-center justify-between gap-4 border-b border-gray-100 p-4 last:border-0 ${
                    isMe ? "bg-[#F5F4FF]" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-bold text-gray-700">
                      {index === 0
                        ? "1"
                        : index === 1
                          ? "2"
                          : index === 2
                            ? "3"
                            : index + 1}
                    </span>

                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">
                        {player.name}
                        {isMe && (
                          <span className="ml-2 text-xs font-medium text-[#302B85]">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {player.forfeited
                          ? "Forfeited"
                          : player.completed
                            ? "Completed"
                            : "Not completed"}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 font-bold text-[#302B85]">
                    {player.score} pts
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-bold text-gray-900">
            Your question review
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Review your answers and learn from each question.
          </p>

          <div className="mt-5 space-y-4">
            {questions.map((item) => {
              const correctAnswer = item.options[item.correct_option];
              const selectedAnswer =
                item.selected_option === null
                  ? null
                  : item.options[item.selected_option];

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-gray-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-gray-500">
                      QUESTION {item.question_order}
                    </p>

                    {item.selected_option === null ? (
                      <span className="flex items-center gap-1 text-xs font-semibold text-amber-600">
                        <Clock3 className="h-4 w-4" />
                        Not answered
                      </span>
                    ) : item.is_correct ? (
                      <span className="flex items-center gap-1 text-xs font-semibold text-green-600">
                        <CheckCircle2 className="h-4 w-4" />
                        Correct
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-semibold text-red-600">
                        <XCircle className="h-4 w-4" />
                        Incorrect
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 font-semibold leading-relaxed text-gray-900">
                    {item.question}
                  </h3>

                  <div className="mt-4 space-y-2">
                    {item.options.map((option, index) => {
                      const isCorrect = index === item.correct_option;
                      const isSelected = index === item.selected_option;

                      return (
                        <div
                          key={index}
                          className={`rounded-xl border p-3 text-sm ${
                            isCorrect
                              ? "border-green-200 bg-green-50 text-green-800"
                              : isSelected
                                ? "border-red-200 bg-red-50 text-red-800"
                                : "border-gray-100 bg-gray-50 text-gray-700"
                          }`}
                        >
                          <span className="mr-2 font-semibold">
                            {String.fromCharCode(65 + index)}.
                          </span>
                          {getOptionLabel(option)}

                          {isCorrect && (
                            <span className="ml-2 text-xs font-semibold">
                              Correct answer
                            </span>
                          )}

                          {isSelected && !isCorrect && (
                            <span className="ml-2 text-xs font-semibold">
                              Your answer
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {item.explanation && (
                    <div className="mt-4 rounded-xl bg-[#F5F4FF] p-4">
                      <p className="text-xs font-bold text-[#302B85]">
                        EXPLANATION
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-gray-700">
                        {item.explanation}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <div className="mt-10 text-center">
          <button
            onClick={() => router.push("/dashboard")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </button>
        </div>
      </div>
    </main>
  );
}
