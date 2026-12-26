
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";

type Flashcard = {
  id: string;
  question: string;
  answer: string;
  source_pages: number[];
  card_order: number;
};

type Deck = {
  id: string;
  title: string;
  document_id: string;
  created_at: string;
};

type CardStatus = "known" | "review";

type SaveProgressPayload = {
  flashcardId?: string;
  status?: CardStatus;
  currentCardIndex?: number;
  reset?: boolean;
};

export default function FlashcardStudyPage() {
  const params = useParams<{ deckId: string }>();
  const router = useRouter();
  const deckId = params.deckId;

  const [deck, setDeck] = useState<Deck | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [answers, setAnswers] = useState<
    Record<string, CardStatus>
  >({});
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [resetting, setResetting] = useState(false);

  // Save study progress to Supabase
  const saveProgress = useCallback(
    async (payload: SaveProgressPayload): Promise<boolean> => {
      try {
        const response = await fetch(`/api/flashcards/${deckId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Could not save your study progress."
          );
        }

        setSaveError("");
        return true;
      } catch (error) {
        console.error("Progress save error:", error);

        setSaveError(
          error instanceof Error
            ? error.message
            : "Your progress could not be saved. Please try again."
        );

        return false;
      }
    },
    [deckId]
  );

  // Load deck and previously saved progress
  const loadDeck = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");

      const response = await fetch(`/api/flashcards/${deckId}`);
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load this deck.");
      }

      const loadedCards: Flashcard[] = result.cards ?? [];

      const savedAnswers: Record<string, CardStatus> = {};

      for (const progress of result.cardProgress ?? []) {
        if (
          (progress.status === "known" ||
            progress.status === "review") &&
          typeof progress.flashcard_id === "string"
        ) {
          savedAnswers[progress.flashcard_id] = progress.status;
        }
      }

      const savedIndex = Number.isInteger(result.currentCardIndex)
        ? result.currentCardIndex
        : 0;

      setDeck(result.deck);
      setCards(loadedCards);
      setAnswers(savedAnswers);
      setCurrentIndex(
        loadedCards.length > 0
          ? Math.min(Math.max(savedIndex, 0), loadedCards.length - 1)
          : 0
      );
      setRevealed(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, [deckId]);

  useEffect(() => {
    loadDeck();
  }, [loadDeck]);

  const currentCard = cards[currentIndex];

  const knownCount = Object.values(answers).filter(
    (value) => value === "known"
  ).length;

  const reviewCount = Object.values(answers).filter(
    (value) => value === "review"
  ).length;

  const reviewedCount = Object.keys(answers).length;

  const progress =
    cards.length > 0
      ? (reviewedCount / cards.length) * 100
      : 0;

  // Mark the current card and save the next position
  async function markCard(status: CardStatus) {
    if (!currentCard) return;

    const nextIndex =
      currentIndex < cards.length - 1
        ? currentIndex + 1
        : currentIndex;

    const saved = await saveProgress({
      flashcardId: currentCard.id,
      status,
      currentCardIndex: nextIndex,
    });

    // Update the screen even if saving fails.
    // The warning will remain visible so the student knows.
    setAnswers((previous) => ({
      ...previous,
      [currentCard.id]: status,
    }));

    setCurrentIndex(nextIndex);
    setRevealed(false);
  }

  async function goToPrevious() {
    if (currentIndex <= 0) return;

    const nextIndex = currentIndex - 1;

    setCurrentIndex(nextIndex);
    setRevealed(false);

    await saveProgress({
      currentCardIndex: nextIndex,
    });
  }

  async function goToNext() {
    if (currentIndex >= cards.length - 1) return;

    const nextIndex = currentIndex + 1;

    setCurrentIndex(nextIndex);
    setRevealed(false);

    await saveProgress({
      currentCardIndex: nextIndex,
    });
  }

  // Reset saved and local progress
  async function restartStudy() {
    setResetting(true);

    const saved = await saveProgress({
      reset: true,
      currentCardIndex: 0,
    });

    if (saved) {
      setCurrentIndex(0);
      setRevealed(false);
      setAnswers({});
      setSaveError("");
    }

    setResetting(false);
  }

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-[#302B85]/20 border-t-[#302B85]" />
          <p className="text-sm text-gray-500">
            Loading your flashcards...
          </p>
        </div>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <XCircle className="mx-auto mb-4 text-red-500" size={40} />

        <h2 className="text-xl font-bold text-gray-900">
          Unable to open flashcards
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          {errorMessage}
        </p>

        <button
          onClick={() => router.push("/flashcards")}
          className="mt-6 rounded-lg bg-[#302B85] px-5 py-3 text-sm font-semibold text-white"
        >
          Back to Flashcards
        </button>
      </div>
    );
  }

  if (!deck || cards.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <BookOpen className="mx-auto mb-4 text-[#302B85]" size={40} />

        <h2 className="text-xl font-bold text-gray-900">
          No flashcards found
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          This deck does not contain any flashcards yet.
        </p>

        <Link
          href="/flashcards"
          className="mt-6 inline-flex rounded-lg bg-[#302B85] px-5 py-3 text-sm font-semibold text-white"
        >
          Back to Flashcards
        </Link>
      </div>
    );
  }

  const completed = reviewedCount === cards.length;

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
      <Link
        href="/flashcards"
        className="mb-7 inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-[#302B85]"
      >
        <ArrowLeft size={16} />
        Back to Flashcards
      </Link>

      <div className="mb-7">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#302B85]">
          <Sparkles size={14} />
          Active recall
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {deck.title}
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Test your understanding and strengthen your memory.
        </p>
      </div>

      {saveError && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {saveError}
        </div>
      )}

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-gray-700">
            Your progress
          </span>

          <span className="text-sm font-semibold text-[#302B85]">
            {reviewedCount} of {cards.length} reviewed
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-[#302B85] transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-5 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 size={15} className="text-green-600" />
            {knownCount} Know it
          </span>

          <span className="flex items-center gap-1.5">
            <XCircle size={15} className="text-orange-500" />
            {reviewCount} Need review
          </span>
        </div>
      </div>

      {completed ? (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center sm:px-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-50">
            <CheckCircle2 size={34} className="text-green-600" />
          </div>

          <h2 className="text-2xl font-bold text-gray-900">
            Study session completed!
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
            You've reviewed all {cards.length} flashcards.
            Keep practising the concepts you find difficult.
          </p>

          <div className="mx-auto mt-7 grid max-w-sm grid-cols-2 gap-3">
            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-2xl font-bold text-green-700">
                {knownCount}
              </p>

              <p className="mt-1 text-xs text-green-700">
                Know it
              </p>
            </div>

            <div className="rounded-xl bg-orange-50 p-4">
              <p className="text-2xl font-bold text-orange-600">
                {reviewCount}
              </p>

              <p className="mt-1 text-xs text-orange-600">
                Need review
              </p>
            </div>
          </div>

          <button
            onClick={restartStudy}
            disabled={resetting}
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {resetting ? (
              <>
                <RotateCcw size={16} className="animate-spin" />
                Resetting...
              </>
            ) : (
              <>
                <RotateCcw size={16} />
                Study again
              </>
            )}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">
              Card {currentIndex + 1} of {cards.length}
            </span>

            <span className="text-xs text-gray-400">
              {answers[currentCard.id]
                ? answers[currentCard.id] === "known"
                  ? "Previously marked: Know it"
                  : "Previously marked: Need review"
                : "Not reviewed yet"}
            </span>
          </div>

          <div className="min-h-[340px] rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-10">
            <div className="mb-7 flex items-center justify-between">
              <span className="rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
                {revealed ? "Answer" : "Question"}
              </span>

              <BookOpen size={20} className="text-gray-300" />
            </div>

            <div className="flex min-h-[190px] flex-col items-center justify-center text-center">
              {!revealed ? (
                <>
                  <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Think about your answer
                  </p>

                  <h2 className="max-w-2xl text-xl font-semibold leading-relaxed text-gray-900 sm:text-2xl">
                    {currentCard.question}
                  </h2>
                </>
              ) : (
                <>
                  <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-[#302B85]">
                    Correct answer
                  </p>

                  <p className="max-w-2xl text-base leading-8 text-gray-700 sm:text-lg">
                    {currentCard.answer}
                  </p>
                </>
              )}
            </div>

            {currentCard.source_pages?.length > 0 && (
              <p className="mt-6 text-center text-xs text-gray-400">
                Source: PDF page
                {currentCard.source_pages.length > 1 ? "s" : ""}{" "}
                {currentCard.source_pages.join(", ")}
              </p>
            )}
          </div>

          {!revealed ? (
            <button
              onClick={() => setRevealed(true)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#25216b]"
            >
              Reveal answer
              <ArrowRight size={17} />
            </button>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                onClick={() => markCard("review")}
                className="flex items-center justify-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-4 text-sm font-semibold text-orange-700 transition hover:bg-orange-100"
              >
                <X size={17} />
                Don't know
              </button>

              <button
                onClick={() => markCard("known")}
                className="flex items-center justify-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-4 text-sm font-semibold text-green-700 transition hover:bg-green-100"
              >
                <Check size={17} />
                I know this
              </button>
            </div>
          )}

          <div className="mt-7 flex items-center justify-between border-t border-gray-100 pt-5">
            <button
              onClick={goToPrevious}
              disabled={currentIndex === 0}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft size={18} />
              Previous
            </button>

            <button
              onClick={goToNext}
              disabled={currentIndex === cards.length - 1}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
