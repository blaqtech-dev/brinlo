
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  FileText,
  Layers3,
  Loader2,
  Sparkles,
  Upload,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Document = {
  id: string;
  title: string;
  file_size: number;
  created_at: string;
  processing_status: string;
};

function formatFileSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FlashcardsLibrary() {
  const router = useRouter();
  const supabase = createClient();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingDocumentId, setGeneratingDocumentId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase
      .from("documents")
      .select("id, title, file_size, created_at, processing_status")
      .eq("processing_status", "completed")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMessage("Unable to load your processed PDFs. Please try again.");
      setDocuments([]);
    } else {
      setDocuments(data ?? []);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  async function generateFlashcards(documentId: string) {
    try {
      setGeneratingDocumentId(documentId);
      setErrorMessage("");

      const response = await fetch(
        `/api/documents/${documentId}/flashcards`,
        { method: "POST" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Flashcard generation failed. Please try again."
        );
      }

      if (!result.deckId) {
        throw new Error("BRINLO could not open the generated flashcard deck.");
      }

      router.push(`/flashcards/${result.deckId}`);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setGeneratingDocumentId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <Sparkles size={14} />
          Active learning
        </div>

        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          AI Flashcards
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 sm:text-base">
          Turn your study materials into interactive flashcards.
          Choose a processed PDF to get started.
        </p>
      </div>

      <div className="mb-8 rounded-2xl bg-[#302B85] p-6 text-white sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Layers3 size={25} />
          </div>

          <div>
            <h2 className="text-lg font-bold">
              Learn through active recall
            </h2>

            <p className="mt-2 max-w-xl text-sm leading-6 text-white/75">
              BRINLO creates question-and-answer cards from your
              study PDFs, helping you remember important concepts
              more effectively.
            </p>
          </div>
        </div>
      </div>

      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            Your processed PDFs
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {documents.length} ready PDF
            {documents.length === 1 ? "" : "s"} available
          </p>
        </div>

        <button
          type="button"
          onClick={loadDocuments}
          disabled={loading || generatingDocumentId !== null}
          aria-label="Refresh processed PDFs"
          className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw
            size={15}
            className={loading ? "animate-spin" : ""}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {errorMessage && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2
            className="animate-spin text-[#302B85]"
            size={26}
          />
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-16 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#302B85]/10">
            <FileText size={26} className="text-[#302B85]" />
          </div>

          <h3 className="font-semibold text-gray-900">
            No processed PDFs yet
          </h3>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
            Upload a study PDF to your library and process it
            before generating flashcards.
          </p>

          <Link
            href="/library"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
          >
            <Upload size={16} />
            Go to My Library
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {documents.map((document) => {
            const isGenerating =
              generatingDocumentId === document.id;

            return (
              <div
                key={document.id}
                className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[#302B85]/40"
              >
                <div className="mb-4 flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
                    <FileText size={22} />
                  </div>

                  <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                    Processed
                  </span>
                </div>

                <h3 className="truncate font-semibold text-gray-900">
                  {document.title}
                </h3>

                <p className="mt-2 text-xs text-gray-500">
                  {formatFileSize(document.file_size)}
                  {" · "}
                  {new Date(document.created_at).toLocaleDateString()}
                </p>

                <div className="mt-5 border-t border-gray-100 pt-4">
                  <button
                    type="button"
                    onClick={() => generateFlashcards(document.id)}
                    disabled={generatingDocumentId !== null}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Generating flashcards...
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} />
                        Generate Flashcards
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
