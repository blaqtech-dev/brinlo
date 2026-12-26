
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Clock3, Loader2, CheckCircle2, Wifi, Trophy } from "lucide-react";

type ArenaQuestion = {
  id: string;
  question: string;
  options: unknown[];
};

type CurrentQuestionResponse = {
  success: boolean;
  completed: boolean;
  question_order?: number;
  total_questions?: number;
  remaining_seconds?: number;
  question: ArenaQuestion | null;
};

type HeartbeatResponse = {
  success: boolean;
  error?: string;
  reconnected?: boolean;
  forfeited?: boolean;
  game_completed?: boolean;
};

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

export default function GamePlayClient({ gameId }: { gameId: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [question, setQuestion] = useState<ArenaQuestion | null>(null);
  const [questionOrder, setQuestionOrder] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(15);
  const [remainingSeconds, setRemainingSeconds] = useState(15);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [playerCompleted, setPlayerCompleted] = useState(false);
  const [forfeited, setForfeited] = useState(false);
  const [gameCompleted, setGameCompleted] = useState(false);
  const [error, setError] = useState("");

  const submissionInProgress = useRef(false);
  const heartbeatInProgress = useRef(false);
  const timeoutSubmittedFor = useRef<string | null>(null);
  const finishedRef = useRef(false);

 const callRpc = useCallback(
  async (name: string, args: Record<string, unknown>): Promise<RpcResult> => {
    return (await supabase.rpc(
      name as never,
      args as never
    )) as unknown as RpcResult;
  },
  [supabase]
);

const loadCurrentQuestion = useCallback(async () => {
  try {
    console.log("Loading current question...", gameId);

    const { data, error: rpcError } = await callRpc(
      "get_arena_current_question",
      { p_game_id: gameId }
    );

    console.log("Current question response:", data);
    console.log("Current question error:", rpcError);

    if (rpcError) {
      setError(rpcError.message);
      setLoading(false);
      return;
    }

    if (!data || typeof data !== "object") {
      setError("The server returned an invalid question response.");
      setLoading(false);
      return;
    }

    const result = data as CurrentQuestionResponse;

    if (!result.success) {
      setError("Unable to retrieve your current question.");
      setLoading(false);
      return;
    }

    if (result.completed || !result.question) {
      setQuestion(null);
      setPlayerCompleted(true);
      setLoading(false);
      return;
    }

    setQuestion(result.question);
    setQuestionOrder(result.question_order ?? 1);
    setTotalQuestions(result.total_questions ?? 15);
    setRemainingSeconds(result.remaining_seconds ?? 15);
    setError("");
    setPlayerCompleted(false);
    timeoutSubmittedFor.current = null;
    setLoading(false);
  } catch (err) {
    console.error("Failed to load current question:", err);
    setError("Something went wrong while loading your question.");
    setLoading(false);
  }
}, [callRpc, gameId]);

  const submitAnswer = useCallback(
    async (selectedOption: number | null) => {
      if (!question || submissionInProgress.current || finishedRef.current) {
        return;
      }

      submissionInProgress.current = true;
      setIsSubmitting(true);
      setError("");

      const { data, error: rpcError } = await callRpc(
        "submit_arena_answer",
        {
          p_game_id: gameId,
          p_question_id: question.id,
          p_selected_option: selectedOption,
        }
      );

      if (rpcError) {
        setError(rpcError.message);
        submissionInProgress.current = false;
        setIsSubmitting(false);
        return;
      }

      const result = data as {
        completed?: boolean;
        already_completed?: boolean;
      };

      if (result.completed || result.already_completed) {
        setQuestion(null);
        setPlayerCompleted(true);
        submissionInProgress.current = false;
        setIsSubmitting(false);
        return;
      }

      await loadCurrentQuestion();

      submissionInProgress.current = false;
      setIsSubmitting(false);
    },
    [callRpc, gameId, loadCurrentQuestion, question]
  );

  // Initial heartbeat, followed by a heartbeat every five seconds.
  useEffect(() => {
    let active = true;

    const checkHeartbeat = async (initial = false) => {
      if (heartbeatInProgress.current || finishedRef.current) return;

      heartbeatInProgress.current = true;

     console.log("Checking game heartbeat...", gameId);

const { data, error: rpcError } = await callRpc(
  "arena_player_heartbeat",
  { p_game_id: gameId }
);

console.log("Heartbeat response:", data);
console.log("Heartbeat error:", rpcError);

      heartbeatInProgress.current = false;

      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
        setLoading(false);
        return;
      }

      const result = data as HeartbeatResponse;

      if (!result.success) {
        setError(result.error ?? "Unable to reconnect to this game.");
        setLoading(false);
        return;
      }

      if (result.forfeited) {
        finishedRef.current = true;
        setForfeited(true);
        setQuestion(null);
        setLoading(false);
        return;
      }
if (result.game_completed) {
  finishedRef.current = true;
  router.replace(`/game-arena/${gameId}/results`);
  return;
}
     if (!initial && result.reconnected) {
  await loadCurrentQuestion();
}
    };

   // Load the first question immediately.
void loadCurrentQuestion();

// Check the player's connection at the same time.
void checkHeartbeat(true);

const heartbeatInterval = window.setInterval(() => {
  void checkHeartbeat();
}, 5000);

    return () => {
      active = false;
      window.clearInterval(heartbeatInterval);
    };
}, [callRpc, gameId, loadCurrentQuestion, router]);

  // Local countdown. The database remains responsible for enforcing time.
  useEffect(() => {
    if (!question || isSubmitting || playerCompleted || forfeited || gameCompleted) {
      return;
    }

    if (remainingSeconds <= 0) {
      if (timeoutSubmittedFor.current !== question.id) {
        timeoutSubmittedFor.current = question.id;
        void submitAnswer(null);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setRemainingSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    question,
    remainingSeconds,
    isSubmitting,
    playerCompleted,
    forfeited,
    gameCompleted,
    submitAnswer,
  ]);

  const optionLabel = (option: unknown) => {
    if (typeof option === "string") return option;

    if (option && typeof option === "object" && "label" in option) {
      return String((option as { label: unknown }).label);
    }

    return String(option);
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#302B85]" />
          <p className="mt-3 text-sm text-gray-600">
            Connecting to your game...
          </p>
        </div>
      </main>
    );
  }

  if (forfeited) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <Wifi className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">
            Game session forfeited
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Your reconnect time expired, so you can no longer continue this game.
          </p>
          <button
            onClick={() => router.push("/game-arena")}
            className="mt-6 rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white hover:bg-[#25216b]"
          >
            Back to Game Arena
          </button>
        </div>
      </main>
    );
  }

  if (gameCompleted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[#302B85]" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">
            Game completed!
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            All players have finished. The results screen will be available next.
          </p>
        </div>
      </main>
    );
  }

  if (playerCompleted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-11 w-11 text-green-600" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">
            You have finished!
          </h1>
          <p className="mt-2 text-sm text-gray-600">
            Waiting for other players to finish. Your score will remain hidden
            until the game ends.
          </p>
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-[#302B85]">
            <Loader2 className="h-4 w-4 animate-spin" />
            Waiting for players...
          </div>
        </div>
      </main>
    );
  }

  if (!question) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <h1 className="text-lg font-bold text-gray-900">
            Unable to load your question
          </h1>
          <p className="mt-2 text-sm text-red-600">
            {error || "Please try again."}
          </p>
          <button
            onClick={() => void loadCurrentQuestion()}
            className="mt-5 rounded-xl bg-[#302B85] px-5 py-3 text-sm font-semibold text-white"
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FAFAFC] px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#302B85]">
              BRINLO GAME ARENA
            </p>
            <h1 className="mt-1 text-xl font-bold text-gray-900">
              Question {questionOrder} of {totalQuestions}
            </h1>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 font-bold ${
              remainingSeconds <= 5
                ? "border-red-200 bg-red-50 text-red-600"
                : "border-gray-200 bg-white text-[#302B85]"
            }`}
          >
            <Clock3 className="h-5 w-5" />
            <span className="tabular-nums">{remainingSeconds}s</span>
          </div>
        </div>

        <div className="mt-6 h-2 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-[#302B85] transition-all duration-300"
            style={{
              width: `${(questionOrder / totalQuestions) * 100}%`,
            }}
          />
        </div>

        <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium text-gray-500">
            Choose the correct answer
          </p>

          <h2 className="mt-4 text-xl font-semibold leading-relaxed text-gray-900 sm:text-2xl">
            {question.question}
          </h2>

          <div className="mt-8 grid gap-3">
            {question.options.map((option, index) => (
              <button
                key={index}
                disabled={isSubmitting || remainingSeconds <= 0}
                onClick={() => void submitAnswer(index)}
                className="flex w-full items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 text-left transition hover:border-[#302B85] hover:bg-[#F5F4FF] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F0EFFF] text-sm font-bold text-[#302B85]">
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="font-medium text-gray-800">
                  {optionLabel(option)}
                </span>
              </button>
            ))}
          </div>

          {isSubmitting && (
            <div className="mt-6 flex items-center justify-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Submitting your answer...
            </div>
          )}

          {error && (
            <p className="mt-4 text-center text-sm text-red-600">{error}</p>
          )}
        </section>

        <p className="mt-5 text-center text-xs text-gray-500">
          Your score and the correct answers will be revealed when the game ends.
        </p>
      </div>
    </main>
  );
}
