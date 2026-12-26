
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  Sparkles,
  MessageSquare,
  UploadCloud,
  Trash2,
  Loader2,
  AlertCircle,
  FolderOpen,
  CheckCircle2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type NoteCollection = {
  id: string;
  title: string;
  description: string | null;
};

type NoteFile = {
  id: string;
  original_name: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  page_count: number;
  processing_status: string;
  recognition_status?: string | null;
  readability?: string | null;
  sort_order: number;
  created_at: string;
};

type ProcessingProgress = {
  completed: number;
  total: number;
  currentName: string;
};

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_FILES = 15;

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isNoteProcessed(file: NoteFile) {
  return (
    file.recognition_status === "completed" ||
    file.recognition_status === "needs_review"
  );
}

async function detectFileType(file: File): Promise<string | null> {
  const bytes = new Uint8Array(
    await file.slice(0, 12).arrayBuffer()
  );

  // JPEG
  if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP
  const header = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));

  if (header === "RIFF" && webp === "WEBP") {
    return "image/webp";
  }

  return null;
}

function getSafeFileName(name: string, mimeType: string) {
  const baseName = name
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);

  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };

  return `${baseName || "note"}.${extensions[mimeType]}`;
}

export default function NoteCollectionPage() {
  const params = useParams<{ collectionId: string }>();
  const collectionId = params.collectionId;

  const supabase = useMemo(() => createClient(), []);

  const [collection, setCollection] = useState<NoteCollection | null>(null);
  const [files, setFiles] = useState<NoteFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadMessage, setUploadMessage] = useState("");
  const [error, setError] = useState("");

  const [processingProgress, setProcessingProgress] =
    useState<ProcessingProgress | null>(null);

  const [processingErrors, setProcessingErrors] = useState<string[]>([]);

  const busy = uploading || processing || reordering || deletingId !== null;

  const loadData = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);

    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in again to access your notes.");
      setLoading(false);
      return;
    }

    const { data: collectionData, error: collectionError } =
      await supabase
        .from("note_collections")
        .select("id, title, description")
        .eq("id", collectionId)
        .eq("user_id", user.id)
        .maybeSingle();

    if (collectionError || !collectionData) {
      setError("This note collection could not be found.");
      setCollection(null);
      setLoading(false);
      return;
    }

    setCollection(collectionData as NoteCollection);

    const { data: fileData, error: fileError } = await supabase
      .from("note_files")
      .select(
        "id, original_name, storage_path, mime_type, file_size_bytes, page_count, processing_status, sort_order, created_at"
      )
      .eq("collection_id", collectionId)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (fileError) {
      setError("Unable to load files in this collection.");
      setLoading(false);
      return;
    }

    const uploadedFiles = (fileData ?? []) as NoteFile[];

    if (uploadedFiles.length > 0) {
      const { data: pageData, error: pageError } = await supabase
        .from("note_pages")
        .select("note_file_id, recognition_status, readability")
        .in(
          "note_file_id",
          uploadedFiles.map((file) => file.id)
        );

      if (pageError) {
        setError("Unable to load AI reading statuses.");
        setLoading(false);
        return;
      }

      const pageStatusMap = new Map(
        (pageData ?? []).map((page) => [
          page.note_file_id,
          {
            recognition_status: page.recognition_status,
            readability: page.readability,
          },
        ])
      );

      setFiles(
        uploadedFiles.map((file) => ({
          ...file,
          ...pageStatusMap.get(file.id),
        }))
      );
    } else {
      setFiles([]);
    }

    setLoading(false);
  }, [supabase, collectionId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleUpload() {
    if (selectedFiles.length === 0 || busy) return;

    setUploading(true);
    setError("");
    setUploadMessage("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in again.");
      setUploading(false);
      return;
    }

    let currentCount = files.length;
    let uploadedCount = 0;

    const errors: string[] = [];

    const nextSortOrder =
      files.length > 0
        ? Math.max(...files.map((file) => file.sort_order ?? 0)) + 1
        : 0;

    for (const [index, file] of selectedFiles.entries()) {
      if (currentCount >= MAX_FILES) {
        errors.push("Your collection has reached its 15-file limit.");
        break;
      }

      if (file.size > MAX_FILE_SIZE) {
        errors.push(`${file.name}: file exceeds the 20 MB limit.`);
        continue;
      }

      if (file.size === 0) {
        errors.push(`${file.name}: this file is empty.`);
        continue;
      }

      let mimeType: string | null = null;

      try {
        mimeType = await detectFileType(file);
      } catch {
        errors.push(`${file.name}: unable to read this file.`);
        continue;
      }

      if (!mimeType) {
        errors.push(
          `${file.name}: unsupported or invalid image. Use JPG, PNG or WEBP.`
        );
        continue;
      }

      const safeName = getSafeFileName(file.name, mimeType);

      const storagePath =
        `${user.id}/${collectionId}/${crypto.randomUUID()}-${safeName}`;

      const { error: storageError } = await supabase.storage
        .from("student-notes")
        .upload(storagePath, file, {
          contentType: mimeType,
          upsert: false,
        });

      if (storageError) {
        errors.push(`${file.name}: upload failed. ${storageError.message}`);
        continue;
      }

      const { error: databaseError } = await supabase
        .from("note_files")
        .insert({
          user_id: user.id,
          collection_id: collectionId,
          original_name: file.name,
          storage_path: storagePath,
          mime_type: mimeType,
          file_size_bytes: file.size,
          page_count: 0,
          processing_status: "uploaded",
          sort_order: nextSortOrder + index,
        });

      if (databaseError) {
        await supabase.storage
          .from("student-notes")
          .remove([storagePath]);

        errors.push(`${file.name}: could not save file details.`);
        continue;
      }

      uploadedCount++;
      currentCount++;
    }

    setSelectedFiles([]);
    setUploading(false);

    await loadData();

    if (uploadedCount > 0) {
      setUploadMessage(
        `${uploadedCount} note${uploadedCount === 1 ? "" : "s"} uploaded successfully.`
      );
    }

    if (errors.length > 0) {
      setError(errors.join(" "));
    }
  }

  async function handleProcessAll() {
    if (processing || files.length === 0) return;

    const filesToProcess = [...files];

    const pendingFiles = filesToProcess.filter(
      (file) => !isNoteProcessed(file)
    );

    if (pendingFiles.length === 0) return;

    setProcessing(true);
    setError("");
    setProcessingErrors([]);
    setUploadMessage("");

    const failedFiles: string[] = [];
    let completedCount = 0;

    setProcessingProgress({
      completed: 0,
      total: pendingFiles.length,
      currentName: pendingFiles[0].original_name,
    });

    for (const file of pendingFiles) {
      setProcessingProgress({
        completed: completedCount,
        total: pendingFiles.length,
        currentName: file.original_name,
      });

      setFiles((current) =>
        current.map((item) =>
          item.id === file.id
            ? { ...item, processing_status: "processing" }
            : item
        )
      );

      try {
        const response = await fetch(
          `/api/notes/${file.id}/process`,
          { method: "POST" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to process this note.");
        }

        if (!data.page) {
          throw new Error("No reading result was returned.");
        }

        const page = data.page;

        setFiles((current) =>
          current.map((item) =>
            item.id === file.id
              ? {
                  ...item,
                  processing_status: "completed",
                  recognition_status: page.recognition_status,
                  readability: page.readability,
                }
              : item
          )
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Something went wrong.";

        failedFiles.push(`${file.original_name}: ${message}`);

        setFiles((current) =>
          current.map((item) =>
            item.id === file.id
              ? { ...item, processing_status: "failed" }
              : item
          )
        );
      }

      completedCount++;

      setProcessingProgress({
        completed: completedCount,
        total: pendingFiles.length,
        currentName:
          completedCount < pendingFiles.length
            ? pendingFiles[completedCount].original_name
            : "Finishing up...",
      });
    }

    setProcessingErrors(failedFiles);
    setProcessing(false);

    await loadData(false);

    if (failedFiles.length === 0) {
      setUploadMessage(
        "All notes have been processed successfully. You can now open Notes AI."
      );
    } else {
      setError(
        `${failedFiles.length} note${failedFiles.length === 1 ? "" : "s"} could not be processed. You can retry them below.`
      );
    }

    setProcessingProgress(null);
  }

  async function handleMoveFile(index: number, direction: -1 | 1) {
    if (busy) return;

    const newIndex = index + direction;

    if (newIndex < 0 || newIndex >= files.length) return;

    const reorderedFiles = [...files];

    [reorderedFiles[index], reorderedFiles[newIndex]] = [
      reorderedFiles[newIndex],
      reorderedFiles[index],
    ];

    setFiles(reorderedFiles);
    setReordering(true);
    setError("");
    setUploadMessage("");

    for (const [position, file] of reorderedFiles.entries()) {
      const { error: updateError } = await supabase
        .from("note_files")
        .update({ sort_order: position })
        .eq("id", file.id)
        .eq("collection_id", collectionId);

      if (updateError) {
        setError("Unable to save the new note order. Please try again.");
        await loadData(false);
        setReordering(false);
        return;
      }
    }

    setReordering(false);
  }

  async function handleDelete(file: NoteFile) {
    if (busy) return;

    const confirmed = window.confirm(
      `Delete "${file.original_name}"? This will permanently remove the uploaded image and its saved page data.`
    );

    if (!confirmed) return;

    setDeletingId(file.id);
    setError("");
    setUploadMessage("");

    const { error: storageError } = await supabase.storage
      .from("student-notes")
      .remove([file.storage_path]);

    if (storageError) {
      setError("Unable to delete the stored image. Please try again.");
      setDeletingId(null);
      return;
    }

    const { error: databaseError } = await supabase
      .from("note_files")
      .delete()
      .eq("id", file.id)
      .eq("collection_id", collectionId);

    if (databaseError) {
      setError(
        "The image was removed from storage, but its database record could not be deleted. Please contact support."
      );
      setDeletingId(null);
      return;
    }

    setDeletingId(null);
    await loadData(false);
  }

  const allNotesProcessed =
    files.length > 0 && files.every(isNoteProcessed);

  const pendingCount = files.filter(
    (file) => !isNoteProcessed(file)
  ).length;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={30} />
      </div>
    );
  }

  if (!collection) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error || "Collection not found."}
        </div>

        <Link
          href="/notes"
          className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-indigo-600"
        >
          <ArrowLeft size={16} />
          Back to Notes
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/notes"
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-indigo-600"
      >
        <ArrowLeft size={16} />
        Back to Notes
      </Link>

      <section>
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
          <FolderOpen size={24} />
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
          {collection.title}
        </h1>

        <p className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
          {collection.description ||
            "Upload and organise your handwritten or typed study notes."}
        </p>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {uploadMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
          <CheckCircle2 size={18} />
          {uploadMessage}
        </div>
      )}

      {/* Upload section */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 sm:p-7">
        <div className="mb-5">
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Upload your notes
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Upload photographs or images of handwritten and typed notes.
          </p>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 px-5 py-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-gray-700 dark:hover:bg-indigo-950/20">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
            <UploadCloud size={28} />
          </div>

          <span className="font-semibold text-gray-900 dark:text-white">
            Choose note images
          </span>

          <span className="mt-2 text-sm text-gray-500">
            JPG, PNG or WEBP
          </span>

          <span className="mt-1 text-xs text-gray-400">
            Maximum 20 MB per image · 15 images per collection
          </span>

          <input
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={busy || files.length >= MAX_FILES}
            onChange={(event) => {
              const remaining = MAX_FILES - files.length;

              setSelectedFiles(
                Array.from(event.target.files ?? []).slice(0, remaining)
              );

              setError("");
              setUploadMessage("");
              event.target.value = "";
            }}
          />
        </label>

        {selectedFiles.length > 0 && (
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                Selected images ({selectedFiles.length})
              </span>

              <button
                type="button"
                onClick={() => setSelectedFiles([])}
                disabled={busy}
                className="text-xs font-medium text-red-500 hover:text-red-600 disabled:opacity-50"
              >
                Clear selection
              </button>
            </div>

            <div className="space-y-2">
              {selectedFiles.map((file, index) => (
                <div
                  key={`${file.name}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-4 py-3 dark:bg-gray-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ImageIcon
                      size={19}
                      className="shrink-0 text-indigo-500"
                    />

                    <span className="truncate text-sm text-gray-700 dark:text-gray-200">
                      {file.name}
                    </span>
                  </div>

                  <span className="shrink-0 text-xs text-gray-400">
                    {formatBytes(file.size)}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleUpload}
              disabled={busy || files.length >= MAX_FILES}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {uploading ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Uploading images...
                </>
              ) : (
                <>
                  <UploadCloud size={17} />
                  Upload selected images
                </>
              )}
            </button>
          </div>
        )}

        {files.length >= MAX_FILES && (
          <p className="mt-4 text-sm text-amber-600">
            This collection has reached its 15-image limit. Delete an image
            to make room for another.
          </p>
        )}
      </section>

      {/* Uploaded notes */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-gray-900 dark:text-white">
              Your uploaded notes
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Use the arrows to change the order of your notes.
            </p>
          </div>

          <span className="text-sm text-gray-500">
            {files.length} / {MAX_FILES}
          </span>
        </div>

        {files.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 px-6 py-12 text-center dark:border-gray-700">
            <ImageIcon size={30} className="mx-auto text-gray-400" />

            <p className="mt-3 font-medium text-gray-800 dark:text-gray-200">
              No notes uploaded yet
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Your uploaded note images will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {files.map((file, index) => {
              const processed = isNoteProcessed(file);

              return (
                <div
                  key={file.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                      <ImageIcon size={21} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                        {index + 1}. {file.original_name}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {formatBytes(file.file_size_bytes)} ·{" "}
                        {new Date(file.created_at).toLocaleDateString()}
                      </p>

                      <p
                        className={`mt-1 text-xs font-medium ${
                          processed
                            ? "text-green-600"
                            : file.processing_status === "failed"
                              ? "text-red-600"
                              : file.processing_status === "processing"
                                ? "text-indigo-600"
                                : "text-gray-500"
                        }`}
                      >
                        {processed
                          ? "AI reading complete"
                          : file.processing_status === "failed"
                            ? "Reading failed — ready to retry"
                            : file.processing_status === "processing"
                              ? "Processing..."
                              : "Awaiting AI reading"}
                      </p>

                      {file.recognition_status === "needs_review" && (
                        <p className="mt-1 text-xs text-amber-600">
                          Some parts may be unclear. You can still use Notes AI.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveFile(index, -1)}
                        disabled={busy || index === 0}
                        title="Move note up"
                        aria-label={`Move ${file.original_name} up`}
                        className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                      >
                        <ArrowUp size={17} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveFile(index, 1)}
                        disabled={busy || index === files.length - 1}
                        title="Move note down"
                        aria-label={`Move ${file.original_name} down`}
                        className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                      >
                        <ArrowDown size={17} />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(file)}
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-red-500 transition hover:bg-red-50 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-red-950/30"
                    >
                      {deletingId === file.id ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Process all notes */}
      {files.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-white">
                Prepare your notes for AI
              </h2>

              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                BRINLO will read your uploaded images one at a time and
                organise their content for studying.
              </p>

              <p className="mt-2 text-xs text-gray-500">
                {files.length - pendingCount} of {files.length} notes ready
              </p>
            </div>

            <button
              type="button"
              onClick={handleProcessAll}
              disabled={busy || pendingCount === 0}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {processing ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Processing notes...
                </>
              ) : allNotesProcessed ? (
                <>
                  <CheckCircle2 size={17} />
                  All notes processed
                </>
              ) : (
                <>
                  <Sparkles size={17} />
                  {processingErrors.length > 0
                    ? "Retry failed notes"
                    : "Process All Notes"}
                </>
              )}
            </button>
          </div>

          {processingProgress && (
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs text-gray-500">
                <span className="truncate">
                  Reading: {processingProgress.currentName}
                </span>

                <span className="shrink-0">
                  {processingProgress.completed} / {processingProgress.total}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${
                      (processingProgress.completed /
                        processingProgress.total) *
                      100
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {processingErrors.length > 0 && !processing && (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/20">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                Some notes could not be processed
              </p>

              <ul className="mt-2 space-y-1 text-xs text-amber-700 dark:text-amber-400">
                {processingErrors.map((item, index) => (
                  <li key={`${item}-${index}`}>{item}</li>
                ))}
              </ul>

              <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
                Select Retry failed notes to try again. Successfully
                processed notes will be skipped.
              </p>
            </div>
          )}
        </section>
      )}

      {/* Notes AI */}
      <section className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-6 dark:border-indigo-900 dark:bg-indigo-950/20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-900/60 dark:text-indigo-300">
              <Sparkles size={21} />
            </div>

            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Notes AI
              </h3>

              <p className="mt-1 max-w-lg text-sm leading-6 text-gray-600 dark:text-gray-400">
                Ask questions, get explanations, summarise your notes and
                prepare for exams using all the notes in this collection.
              </p>
            </div>
          </div>

          {allNotesProcessed ? (
            <Link
              href={`/notes/${collectionId}/ai`}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              <MessageSquare size={17} />
              Open Notes AI
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-indigo-300 px-5 py-3 text-sm font-semibold text-white opacity-70 dark:bg-indigo-900"
            >
              <MessageSquare size={17} />
              Open Notes AI
            </button>
          )}
        </div>

        {!allNotesProcessed && (
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
            Process all uploaded notes before opening Notes AI.
          </p>
        )}
      </section>
    </main>
  );
}
