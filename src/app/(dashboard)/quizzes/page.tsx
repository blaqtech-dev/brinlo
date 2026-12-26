
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardList,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type DocumentRecord = {
  id: string;
  file_name?: string;
  name?: string;
  title?: string;
  page_count?: number;
  total_pages?: number;
  processing_status: string;
  created_at: string;
};

type QuizRecord = {
  id: string;
  document_id: string;
  title: string;
  created_at: string;
};

export default function QuizzesPage() {
  const router = useRouter();
  const supabase = createClient();

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [quizzes, setQuizzes] = useState<QuizRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function loadLibrary() {
    setLoading(true);
    setError("");

    try {
      const [
        { data: documentData, error: documentError },
        { data: quizData, error: quizError },
      ] = await Promise.all([
        supabase
          .from("documents")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("quizzes")
          .select("id, document_id, title, created_at")
          .order("created_at", { ascending: false }),
      ]);

      if (documentError) throw documentError;
      if (quizError) throw quizError;

      setDocuments((documentData ?? []) as DocumentRecord[]);
      setQuizzes((quizData ?? []) as QuizRecord[]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load your quiz library."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLibrary();
  }, []);

  async function generateQuiz(documentId: string) {
    setGeneratingId(documentId);
    setError("");

    try {
      const response = await fetch(
        `/api/documents/${documentId}/quizzes`,
        { method: "POST" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Quiz generation failed.");
      }

      router.push(`/quizzes/${result.quizId}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
      setGeneratingId(null);
    }
  }

  const readyDocuments = documents.filter(
    (document) => document.processing_status === "completed"
  );

  function getDocumentTitle(document: DocumentRecord) {
    return (
      document.file_name ||
      document.name ||
      document.title ||
      "Untitled document"
    );
  }

  function getPageCount(document: DocumentRecord) {
    return document.page_count ?? document.total_pages ?? null;
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 pb-12">
      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-violet-600">
          <Sparkles size={16} />
          <span>AI-powered learning</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          AI Quizzes
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
          Test your understanding with quizzes generated from your own study
          materials.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <FileText size={20} />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {documents.length}
          </p>
          <p className="mt-1 text-sm text-slate-500">Uploaded documents</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <ClipboardList size={20} />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {quizzes.length}
          </p>
          <p className="mt-1 text-sm text-slate-500">Available quizzes</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={20} />
          </div>
          <p className="text-2xl font-bold text-slate-900">
            {readyDocuments.length}
          </p>
          <p className="mt-1 text-sm text-slate-500">Ready to generate</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Your study materials
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Choose a processed PDF to create or continue a quiz.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-52 items-center justify-center">
          <Loader2 className="animate-spin text-violet-600" size={28} />
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <BookOpen className="mx-auto mb-4 text-slate-400" size={34} />
          <h3 className="font-semibold text-slate-900">
            No study materials yet
          </h3>
          <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
            Upload and process a PDF in your library before generating a quiz.
          </p>
          <button
            onClick={() => router.push("/library")}
            className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-violet-700"
          >
            Go to my library
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {documents.map((document) => {
          const documentQuizzes = quizzes.filter(
  (quiz) => quiz.document_id === document.id
);

const quizCount = documentQuizzes.length;
const quizLimit = 3;
const remainingQuizzes = Math.max(0, quizLimit - quizCount);

            const isReady =
              document.processing_status === "completed";

            const isGenerating = generatingId === document.id;

            return (
              <div
                key={document.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-violet-200 hover:shadow-sm"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                    <FileText size={23} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-semibold text-slate-900">
                      {getDocumentTitle(document)}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      {getPageCount(document) != null
                        ? `${getPageCount(document)} pages`
                        : "PDF document"}
                    </p>

                    <div className="mt-3">
                      {isReady ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                          <CheckCircle2 size={13} />
                          Ready to study
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                          {document.processing_status === "processing"
                            ? "Processing..."
                            : "Not ready"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

          <div className="mt-5 border-t border-slate-100 pt-4 space-y-4">
  {documentQuizzes.length > 0 && (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-800">
          Your quizzes
        </p>

        <span className="text-xs text-slate-500">
          {quizCount}/{quizLimit} generated
        </span>
      </div>

      {documentQuizzes.map((quiz, index) => (
        <div
          key={quiz.id}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800">
              {quiz.title}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Quiz {quizCount - index}
            </p>
          </div>

          <button
            onClick={() => router.push(`/quizzes/${quiz.id}`)}
            className="shrink-0 rounded-lg bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-100"
          >
            Study Quiz
          </button>
        </div>
      ))}
    </div>
  )}

  {remainingQuizzes > 0 ? (
    <div>
      <button
        onClick={() => generateQuiz(document.id)}
        disabled={!isReady || generatingId !== null}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isGenerating ? (
          <>
            <Loader2 size={17} className="animate-spin" />
            Generating quiz...
          </>
        ) : (
          <>
            <Sparkles size={17} />
            {quizCount === 0
              ? "Generate Quiz"
              : "Generate Another Quiz"}
          </>
        )}
      </button>

      <p className="mt-2 text-center text-xs text-slate-500">
        {remainingQuizzes} quiz generation
        {remainingQuizzes === 1 ? "" : "s"} remaining for this PDF.
      </p>
    </div>
  ) : (
    <div className="rounded-xl bg-violet-50 p-3 text-center">
      <p className="text-sm font-semibold text-violet-800">
        Quiz generation limit reached
      </p>
      <p className="mt-1 text-xs text-violet-600">
        You've generated all 3 quizzes for this PDF. You can still
        retake your existing quizzes and review your previous results.
      </p>
    </div>
  )}
</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
