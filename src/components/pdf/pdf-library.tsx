
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  FileText,
  Trash2,
  ExternalLink,
  Loader2,
  FileUp,
  BookOpen,
    Share2,
    Sparkles,
  Brain,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import SharePdfDialog from "@/components/pdf/share-pdf-dialog";
import Link from "next/link";

type Document = {
  id: string;
  title: string;
  file_path: string;
  file_size: number;
  created_at: string;
  processing_status: string;
};

type PdfUploadUsage = {
  planCode: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;

function formatFileSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}




export default function PdfLibrary() {
  const supabase = createClient();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<Document[]>([]);
  const [flashcardDecks, setFlashcardDecks] = useState<
  Record<string, string>
>({});
const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [uploadUsage, setUploadUsage] =
  useState<PdfUploadUsage | null>(null);
  const [sharingDocument, setSharingDocument] =
  useState<Document | null>(null);

const loadDocuments = useCallback(async () => {
  setLoading(true);

  const { data, error } = await supabase
    .from("documents")
    .select(
      "id, title, file_path, file_size, created_at, processing_status"
    )
    .order("created_at", { ascending: false });

  if (error) {
    setErrorMessage("Unable to load your documents. Please refresh.");
    setLoading(false);
    return;
  }

  setDocuments(data ?? []);

  // Load the current monthly PDF upload allowance.
try {
  const usageResponse = await fetch("/api/documents/upload", {
    cache: "no-store",
  });

  const usageResult = await usageResponse.json();

  if (usageResponse.ok && usageResult.success) {
    setUploadUsage(usageResult);
  } else {
    console.error("Unable to load PDF upload usage:", usageResult);
    setUploadUsage(null);
  }
} catch (usageError) {
  console.error("PDF upload usage request failed:", usageError);
  setUploadUsage(null);
}

  const { data: decks, error: deckError } = await supabase
    .from("flashcard_decks")
    .select("id, document_id")
    .order("created_at", { ascending: true });

  if (deckError) {
    console.error("Flashcard deck loading error:", deckError);
    setErrorMessage("Unable to load your flashcard information.");
  } else {
    const deckMap: Record<string, string> = {};

    (decks ?? []).forEach((deck) => {
      if (!deckMap[deck.document_id]) {
        deckMap[deck.document_id] = deck.id;
      }
    });

    setFlashcardDecks(deckMap);
  }

  setLoading(false);
}, [supabase]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);


async function uploadPdf(file?: File) {
  if (!file || uploading) return;

  if (uploadUsage && uploadUsage.remaining <= 0) {
  setErrorMessage("You've reached your monthly PDF upload limit.");
  return;
}

  setMessage("");
  setErrorMessage("");

  if (!file.name.toLowerCase().endsWith(".pdf")) {
    setErrorMessage("Please select a PDF file.");
    return;
  }

  if (file.type && file.type !== "application/pdf") {
    setErrorMessage("Only PDF files are supported.");
    return;
  }

  if (file.size > MAX_FILE_SIZE) {
    setErrorMessage("Your PDF exceeds the 50 MB file size limit.");
    return;
  }

  if (file.size === 0) {
    setErrorMessage("This file is empty.");
    return;
  }

  const signature = await file.slice(0, 5).arrayBuffer();
  const signatureText = new TextDecoder().decode(signature);

  if (signatureText !== "%PDF-") {
    setErrorMessage("This file does not appear to be a valid PDF.");
    return;
  }

  setUploading(true);
  setMessage("Preparing your PDF...");

  let uploadedPath = "";

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.push("/login");
      return;
    }

    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${user.id}/${crypto.randomUUID()}-${safeFileName}`;

    setMessage("Uploading your PDF...");

    const { error: uploadError } = await supabase.storage
      .from("student-pdfs")
      .upload(filePath, file, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    uploadedPath = filePath;

    setMessage("Verifying your PDF...");

    const response = await fetch("/api/documents/upload", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        filePath,
        title: file.name.replace(/\.pdf$/i, ""),
      }),
    });

    const result = await response.json();

   if (!response.ok) {
  await supabase.storage
    .from("student-pdfs")
    .remove([uploadedPath]);

  uploadedPath = "";

  if (result.code === "PDF_UPLOAD_LIMIT_REACHED") {
    setUploadUsage((previous) =>
      previous
        ? {
            ...previous,
            used: result.used,
            limit: result.limit,
            remaining: 0,
            planCode: result.planCode,
          }
        : previous
    );

    setErrorMessage(
      "You've reached your monthly PDF upload limit."
    );

    return;
  }

  throw new Error(
    result.error || "Unable to save your PDF."
  );
}

    uploadedPath = "";

    setMessage("Your PDF was uploaded successfully!");
    await loadDocuments();
  } catch (error) {
    if (uploadedPath) {
      await supabase.storage
        .from("student-pdfs")
        .remove([uploadedPath]);
    }

    setErrorMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong while uploading your PDF."
    );
  } finally {
    setUploading(false);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }
}


  async function processPdf(document: Document) {
    if (processingId) return;

    setProcessingId(document.id);
    setMessage(`Processing "${document.title}"...`);
    setErrorMessage("");

    try {
      const response = await fetch(
        `/api/documents/${document.id}/process`,
        {
          method: "POST",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to process this PDF.");
      }

      setMessage(
        `${document.title}: ${result.message} Pages: ${result.pageCount}.`
      );

      await loadDocuments();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while processing this PDF."
      );

      await loadDocuments();
    } finally {
      setProcessingId(null);
    }
  }

  async function generateOrStudyFlashcards(document: Document) {
  const existingDeckId = flashcardDecks[document.id];

  // If a deck already exists, open it.
  if (existingDeckId) {
    router.push(`/flashcards/${existingDeckId}`);
    return;
  }

  if (generatingId) return;

  setGeneratingId(document.id);
  setMessage(`Generating flashcards for "${document.title}"...`);
  setErrorMessage("");

  try {
    const response = await fetch(
      `/api/documents/${document.id}/flashcards`,
      {
        method: "POST",
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error || "Unable to generate flashcards."
      );
    }

    if (!result.deckId) {
      throw new Error("The flashcard deck could not be opened.");
    }

    setFlashcardDecks((previous) => ({
      ...previous,
      [document.id]: result.deckId,
    }));

    setMessage(result.message || "Flashcards are ready!");

    router.push(`/flashcards/${result.deckId}`);
  } catch (error) {
    setErrorMessage(
      error instanceof Error
        ? error.message
        : "Something went wrong while generating flashcards."
    );
  } finally {
    setGeneratingId(null);
  }
}

  async function openPdf(filePath: string) {
    setErrorMessage("");

    const { data, error } = await supabase.storage
      .from("student-pdfs")
      .createSignedUrl(filePath, 60);

    if (error || !data?.signedUrl) {
      setErrorMessage("Unable to open this PDF. Please try again.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }


async function deletePdf(document: Document) {
  const confirmed = window.confirm(
    `Are you sure you want to delete "${document.title}"?`
  );

  if (!confirmed) return;

  setErrorMessage("");
  setMessage("");

  try {
    const response = await fetch(
      `/api/documents/${document.id}/delete`,
      {
        method: "POST",
      }
    );

    const result = await response.json();

    if (!response.ok) {
      setErrorMessage(
        result.error || "Unable to delete this PDF."
      );
      return;
    }

    setMessage("Document deleted successfully.");
    await loadDocuments();
  } catch (error) {
    console.error("PDF deletion request failed:", error);
    setErrorMessage("Something went wrong while deleting this PDF.");
  }
}


  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];

    if (event.dataTransfer.files.length > 1) {
      setErrorMessage("Please upload one PDF at a time.");
      return;
    }

    uploadPdf(file);
  }

  function getStatusLabel(status: string) {
    switch (status) {
      case "completed":
        return "Processed";
      case "processing":
        return "Processing";
      case "failed":
        return "Failed";
      case "queued":
        return "Queued";
      default:
        return "Not processed";
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <BookOpen size={14} />
          Your study materials
        </div>

        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          My Library
        </h1>

        <p className="mt-2 text-sm text-gray-500 sm:text-base">
          Upload and manage your study PDFs in one place.
        </p>
      </div>

      {uploadUsage && (
  <div className="mb-7 rounded-2xl border border-gray-200 bg-white p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="font-semibold text-gray-900">
          Monthly PDF uploads
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {uploadUsage.used} of {uploadUsage.limit} uploads used
        </p>
      </div>

      <span className="rounded-full bg-[#302B85]/10 px-3 py-1 text-xs font-semibold capitalize text-[#302B85]">
        {uploadUsage.planCode === "pro" ? "BRINLO Pro" : "Free plan"}
      </span>
    </div>

    <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100">
      <div
        className="h-full rounded-full bg-[#302B85] transition-all"
        style={{
          width: `${Math.min(
            (uploadUsage.used / uploadUsage.limit) * 100,
            100
          )}%`,
        }}
      />
    </div>

    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-gray-500">
        {uploadUsage.remaining} upload
        {uploadUsage.remaining === 1 ? "" : "s"} remaining
        {" · "}
        Resets {new Date(uploadUsage.resetsAt).toLocaleDateString(
          "en-NG",
          { day: "numeric", month: "long" }
        )}
      </p>

      {uploadUsage.remaining === 0 &&
        uploadUsage.planCode !== "pro" && (
          <Link
            href="/pricing"
            className="text-sm font-semibold text-[#302B85] hover:underline"
          >
            Upgrade to Pro →
          </Link>
        )}
    </div>
  </div>
)}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mb-10 rounded-2xl border-2 border-dashed p-8 text-center transition sm:p-12 ${
          dragging
            ? "border-[#302B85] bg-[#302B85]/5"
            : "border-gray-300 bg-white"
        }`}
      >
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#302B85]/10 text-[#302B85]">
          <FileUp size={30} />
        </div>

        <h2 className="text-lg font-bold text-gray-900">
          Upload your study PDF
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Drag and drop your PDF here, or select it from your device.
        </p>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || (uploadUsage?.remaining ?? 1) <= 0}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 size={17} className="animate-spin" />
          ) : (
            <Upload size={17} />
          )}

          {uploading ? "Uploading..." : "Choose PDF"}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
        disabled={uploading || (uploadUsage?.remaining ?? 1) <= 0}
          onChange={(event) => uploadPdf(event.target.files?.[0])}
        />

        <p className="mt-4 text-xs text-gray-400">
          PDF files only · Maximum size: 50 MB
        </p>
      </div>

      {message && (
        <div className="mb-5 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {message}
        </div>
      )}

      {errorMessage && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            Your documents
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {documents.length} PDF{documents.length === 1 ? "" : "s"} uploaded
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2 className="animate-spin text-[#302B85]" size={25} />
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-16 text-center">
          <FileText className="mx-auto mb-4 text-gray-300" size={35} />

          <h3 className="font-semibold text-gray-800">
            Your library is empty
          </h3>

          <p className="mt-2 text-sm text-gray-500">
            Upload your first study PDF to get started.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {documents.map((document) => (
            <div
              key={document.id}
              className="rounded-xl border border-gray-200 bg-white p-5"
            >
              <div className="mb-4 flex items-start justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <FileText size={22} />
                </div>

                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                  PDF
                </span>
              </div>

            <h3
  className="font-semibold text-gray-900"
  title={document.title}
>
  {document.title.length > 30
    ? `${document.title.slice(0, 30)}...`
    : document.title}
</h3>

              <p className="mt-2 text-xs text-gray-500">
                {formatFileSize(document.file_size)}
                {" · "}
                {new Date(document.created_at).toLocaleDateString()}
              </p>

              <div className="mt-3">
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    document.processing_status === "completed"
                      ? "bg-green-50 text-green-700"
                      : document.processing_status === "failed"
                        ? "bg-red-50 text-red-700"
                        : document.processing_status === "processing"
                          ? "bg-blue-50 text-blue-700"
                          : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {getStatusLabel(document.processing_status)}
                </span>
              </div>

              <div className="mt-5 flex flex-col gap-2 border-t border-gray-100 pt-4">
              
<button
  type="button"
  onClick={() => {
    if (document.processing_status === "completed") {
      router.push(`/learn/${document.id}`);
    } else {
      processPdf(document);
    }
  }}
  disabled={
    processingId !== null ||
    document.processing_status === "processing" ||
    document.processing_status === "queued"
  }
  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
>
  {processingId === document.id ||
  document.processing_status === "processing" ||
  document.processing_status === "queued" ? (
    <Loader2 size={16} className="animate-spin" />
  ) : document.processing_status === "completed" ? (
    <Sparkles size={16} />
  ) : (
    <Brain size={16} />
  )}

  {processingId === document.id ||
  document.processing_status === "processing"
    ? "Processing PDF..."
    : document.processing_status === "queued"
      ? "Queued..."
      : document.processing_status === "completed"
        ? "Open AI Tutor"
        : document.processing_status === "failed"
          ? "Try Again"
          : "Process PDF"}
</button>


                <div className="flex flex-col gap-2">
<button
  type="button"
  onClick={() => generateOrStudyFlashcards(document)}
  disabled={
    document.processing_status !== "completed" ||
    generatingId !== null
  }
  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85]/10 px-3 py-2.5 text-sm font-semibold text-[#302B85] transition hover:bg-[#302B85]/15 disabled:cursor-not-allowed disabled:opacity-40"
>
  {generatingId === document.id ? (
    <Loader2 size={16} className="animate-spin" />
  ) : (
    <BookOpen size={16} />
  )}

  {generatingId === document.id
    ? "Generating Flashcards..."
    : flashcardDecks[document.id]
      ? "Study Flashcards"
      : "Generate Flashcards"}
</button>

  <div className="flex flex-col gap-2">
  <div className="flex items-center gap-2">
    <button
      type="button"
      onClick={() => openPdf(document.file_path)}
      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
    >
      Open PDF
      <ExternalLink size={15} />
    </button>

    <button
      type="button"
      onClick={() => deletePdf(document)}
      disabled={processingId === document.id}
      aria-label={`Delete ${document.title}`}
      className="rounded-lg border border-gray-200 p-2.5 text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
    >
      <Trash2 size={17} />
    </button>
  </div>

  <button
    type="button"
    onClick={() => setSharingDocument(document)}
    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#302B85]/20 bg-[#302B85]/5 px-3 py-2.5 text-sm font-semibold text-[#302B85] transition hover:bg-[#302B85]/10"
  >
    <Share2 size={16} />
    Share Study Material
  </button>
</div>
</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {sharingDocument && (
  <SharePdfDialog
    document={sharingDocument}
    onClose={() => setSharingDocument(null)}
    onSuccess={() => {
      setSharingDocument(null);
      setMessage("Your study material has been saved successfully!");
      setErrorMessage("");
    }}
  />
)}
    </div>
  );
}
