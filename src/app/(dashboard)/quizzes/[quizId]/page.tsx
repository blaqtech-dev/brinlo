
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardList,
  Loader2,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";

type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  explanation: string;
  source_pages: number[];
  question_order: number;
};

type Quiz = {
  id: string;
  title: string;
  document_id: string;
  created_at: string;
};

type ReviewQuestion = QuizQuestion & {
  selected_option: number;
  correct_option: number;
  is_correct: boolean;
};

type QuizResult = {
  success: boolean;
  quizTitle: string;
  attemptId: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  review: ReviewQuestion[];
};

export default function QuizStudyPage() {
  const params = useParams();
  const router = useRouter();
  const quizId = params.quizId as string;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadQuiz() {
      try {
        const response = await fetch(`/api/quizzes/${quizId}`);
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || "Unable to load this quiz.");
        }

        setQuiz(data.quiz);
        setQuestions(data.questions);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading the quiz."
        );
      } finally {
        setLoading(false);
      }
    }

    if (quizId) loadQuiz();
  }, [quizId]);

  const currentQuestion = questions[currentIndex];
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(answers).length;
  const progress =
    totalQuestions > 0
      ? ((currentIndex + 1) / totalQuestions) * 100
      : 0;

  function selectAnswer(optionIndex: number) {
    if (!currentQuestion || submitting) return;

    setAnswers((previous) => ({
      ...previous,
      [currentQuestion.id]: optionIndex,
    }));
  }

  function goToPrevious() {
    setCurrentIndex((previous) => Math.max(0, previous - 1));
  }

  function goToNext() {
    setCurrentIndex((previous) =>
      Math.min(totalQuestions - 1, previous + 1)
    );
  }

  async function submitQuiz() {
    if (answeredCount !== totalQuestions || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const submittedAnswers = questions.map((question) => ({
        question_id: question.id,
        selected_option: answers[question.id],
      }));

      const response = await fetch(`/api/quizzes/${quizId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          answers: submittedAnswers,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to submit your quiz.");
      }

      setResult(data as QuizResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Quiz submission failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function restartQuiz() {
    setAnswers({});
    setCurrentIndex(0);
    setResult(null);
    setError("");
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="animate-spin text-violet-600" size={30} />
      </div>
    );
  }

  if (error && !quiz && !result) {
    return (
      <div className="mx-auto max-w-xl py-20 text-center">
        <XCircle className="mx-auto mb-4 text-red-500" size={40} />
        <h2 className="text-xl font-semibold text-slate-900">
          Unable to open quiz
        </h2>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <button
          onClick={() => router.push("/quizzes")}
          className="mt-10  rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-700"
        >
          Back to quizzes
        </button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto max-w-4xl space-y-8 pb-12">
        <button
          onClick={() => router.push("/quizzes")}
          className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-violet-600"
        >
          <ArrowLeft size={17} />
          Back to quizzes
        </button>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <Trophy size={32} />
          </div>

          <p className="mt-5 text-sm font-medium text-violet-600">
            Quiz completed
          </p>

          <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
            {result.quizTitle}
          </h1>

          <div className="my-8">
            <p className="text-5xl font-bold tracking-tight text-slate-900">
              {result.percentage}%
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Your overall score
            </p>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-2 gap-4">
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-2xl font-bold text-emerald-700">
                {result.score}
              </p>
              <p className="mt-1 text-xs text-emerald-700">
                Correct answers
              </p>
            </div>

            <div className="rounded-2xl bg-slate-100 p-4">
              <p className="text-2xl font-bold text-slate-800">
                {result.totalQuestions}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Total questions
              </p>
            </div>
          </div>

          <button
            onClick={restartQuiz}
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-700"
          >
            <RotateCcw size={17} />
            Try again
          </button>
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Answer review
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review your answers and understand the correct options.
          </p>
        </div>

        <div className="space-y-5">
          {result.review.map((question, index) => (
            <div
              key={question.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Question {index + 1}
                </p>

                {question.is_correct ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 size={14} />
                    Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-600">
                    <XCircle size={14} />
                    Incorrect
                  </span>
                )}
              </div>

              <h3 className="mt-3 font-semibold leading-7 text-slate-900">
                {question.question}
              </h3>

              <div className="mt-4 space-y-2">
                {question.options.map((option, optionIndex) => {
                  const isCorrect =
                    optionIndex === question.correct_option;
                  const isSelected =
                    optionIndex === question.selected_option;

                  let optionStyle =
                    "border-slate-200 bg-white text-slate-600";

                  if (isCorrect) {
                    optionStyle =
                      "border-emerald-300 bg-emerald-50 text-emerald-800";
                  } else if (isSelected) {
                    optionStyle =
                      "border-red-300 bg-red-50 text-red-700";
                  }

                  return (
                    <div
                      key={optionIndex}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${optionStyle}`}
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-current text-xs font-semibold">
                        {String.fromCharCode(65 + optionIndex)}
                      </span>

                      <span className="flex-1">{option}</span>

                      {isCorrect && (
                        <CheckCircle2 size={17} />
                      )}

                      {isSelected && !isCorrect && (
                        <XCircle size={17} />
                      )}
                    </div>
                  );
                })}
              </div>

              {question.explanation && (
                <div className="mt-4 rounded-xl bg-violet-50 p-4">
                  <p className="text-xs font-semibold text-violet-700">
                    Explanation
                  </p>
                  <p className="mt-1 text-sm leading-6 text-slate-700">
                    {question.explanation}
                  </p>
                </div>
              )}

              {question.source_pages?.length > 0 && (
                <p className="mt-3 text-xs text-slate-400">
                  Source PDF pages: {question.source_pages.join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="py-20 text-center">
        <p className="text-slate-600">No questions are available.</p>
        <button
          onClick={() => router.push("/quizzes")}
          className="mt-4 text-sm font-semibold text-violet-600"
        >
          Back to quizzes
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <button
        onClick={() => router.push("/quizzes")}
        className="flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-violet-600"
      >
        <ArrowLeft size={17} />
        Back to quizzes
      </button>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-violet-600">
              BRINLO AI Quiz
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              {quiz?.title || "Your Quiz"}
            </h1>
          </div>

          <div className="rounded-xl bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700">
            {currentIndex + 1} / {totalQuestions}
          </div>
        </div>

        <div className="mt-6 h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-violet-600 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-2 flex justify-between text-xs text-slate-400">
          <span>{answeredCount} answered</span>
          <span>{totalQuestions - answeredCount} remaining</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <ClipboardList size={15} />
          Question {currentIndex + 1}
        </div>

        <h2 className="mt-5 text-lg font-semibold leading-8 text-slate-900 sm:text-xl">
          {currentQuestion.question}
        </h2>

        <p className="mt-2 text-sm text-slate-500">
          Select the correct answer.
        </p>

        <div className="mt-7 space-y-3">
          {currentQuestion.options.map((option, index) => {
            const selected =
              answers[currentQuestion.id] === index;

            return (
              <button
                key={index}
                onClick={() => selectAnswer(index)}
                disabled={submitting}
                className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left transition ${
                  selected
                    ? "border-violet-400 bg-violet-50 text-violet-800"
                    : "border-slate-200 bg-white text-slate-700 hover:border-violet-200 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold ${
                    selected
                      ? "border-violet-400 bg-violet-600 text-white"
                      : "border-slate-200 bg-white text-slate-500"
                  }`}
                >
                  {String.fromCharCode(65 + index)}
                </span>

                <span className="flex-1 text-sm font-medium leading-6">
                  {option}
                </span>

                {selected ? (
                  <CheckCircle2
                    size={19}
                    className="shrink-0 text-violet-600"
                  />
                ) : (
                  <Circle
                    size={19}
                    className="shrink-0 text-slate-300"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <button
            onClick={goToPrevious}
            disabled={currentIndex === 0 || submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft size={17} />
            Previous
          </button>

          {currentIndex < totalQuestions - 1 ? (
            <button
              onClick={goToNext}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
            >
              Next question
              <ArrowRight size={17} />
            </button>
          ) : (
            <button
              onClick={submitQuiz}
              disabled={
                submitting || answeredCount !== totalQuestions
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  Submit quiz
                  <CheckCircle2 size={17} />
                </>
              )}
            </button>
          )}
        </div>

        {currentIndex === totalQuestions - 1 &&
          answeredCount !== totalQuestions && (
            <p className="mt-4 text-right text-xs text-amber-600">
              Please answer all questions before submitting.
            </p>
          )}
      </div>

      <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
        <BookOpen
          size={18}
          className="mt-0.5 shrink-0 text-slate-400"
        />
        <p className="text-xs leading-5 text-slate-500">
          Take your time and choose the best answer. You can move
          backwards to review or change your answers before submitting.
        </p>
      </div>
    </div>
  );
}
