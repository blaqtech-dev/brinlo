
"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  FileText,
  Image as ImageIcon,
  Download,
  Eye,
  Loader2,
  Trash2,
  X,
  RefreshCw,
  Paperclip,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SharedFile = {
  id: string;
  room_id: string;
  uploaded_by: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  signedUrl?: string | null;
};

type StudyRoomMaterialsProps = {
  roomId: string;
  currentUserId: string;
  isHost: boolean;
};
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

export default function StudyRoomMaterials({
  roomId,
  currentUserId,
  isHost,
}: StudyRoomMaterialsProps) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<SharedFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [selectedFile, setSelectedFile] = useState<SharedFile | null>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("group_study_room_files")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as SharedFile[];

    const filesWithUrls = await Promise.all(
      rows.map(async (file) => {
        const { data: signedData } = await supabase.storage
          .from("study-room-files")
          .createSignedUrl(file.storage_path, 3600);

        return {
          ...file,
          signedUrl: signedData?.signedUrl ?? null,
        };
      })
    );

    setFiles(filesWithUrls);
    setLoading(false);
  }, [roomId, supabase]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const handleFileChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again later.
    event.target.value = "";

    if (!file) return;

    setError("");

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Please upload a JPG, PNG, WebP image or PDF.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("This file is larger than the 10 MB limit.");
      return;
    }

    setUploading(true);

    const extension = file.name.split(".").pop()?.toLowerCase() || "file";
    const safeExtension = extension.replace(/[^a-z0-9]/g, "") || "file";

    const storagePath = `${roomId}/${currentUserId}/${crypto.randomUUID()}.${safeExtension}`;

    // Upload the actual file to private Supabase Storage.
    const { error: uploadError } = await supabase.storage
      .from("study-room-files")
      .upload(storagePath, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      setError(uploadError.message);
      setUploading(false);
      return;
    }

    // Save information about the uploaded file in the database.
    const { error: insertError } = await supabase
      .from("group_study_room_files")
      .insert({
        room_id: roomId,
        uploaded_by: currentUserId,
        file_name: file.name,
        storage_path: storagePath,
        mime_type: file.type,
        file_size: file.size,
      });

    if (insertError) {
      // Remove the uploaded file if saving its information fails.
      await supabase.storage
        .from("study-room-files")
        .remove([storagePath]);

      setError(insertError.message);
      setUploading(false);
      return;
    }

    await loadFiles();
    setUploading(false);
  };

  const handleDownload = async (file: SharedFile) => {
    setError("");

    const { data, error: downloadError } = await supabase.storage
      .from("study-room-files")
      .createSignedUrl(file.storage_path, 60, {
        download: file.file_name,
      });

    if (downloadError || !data?.signedUrl) {
      setError(downloadError?.message || "Could not download this file.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const handleDelete = async (file: SharedFile) => {
  const canDelete =
    file.uploaded_by === currentUserId || isHost;

  if (!canDelete) return;

  const confirmed = window.confirm(
    `Are you sure you want to delete "${file.file_name}"?`
  );

  if (!confirmed) return;

  setDeletingFileId(file.id);
  setError("");

  // Remove the actual file from private storage.
  const { error: storageError } = await supabase.storage
    .from("study-room-files")
    .remove([file.storage_path]);

  if (storageError) {
    setError(storageError.message);
    setDeletingFileId(null);
    return;
  }

  // Remove its database record.
  const { error: deleteError } = await supabase
    .from("group_study_room_files")
    .delete()
    .eq("id", file.id)
    .eq("room_id", roomId);

  if (deleteError) {
    setError(deleteError.message);
    setDeletingFileId(null);
    return;
  }

  if (selectedFile?.id === file.id) {
    setSelectedFile(null);
  }

  await loadFiles();
  setDeletingFileId(null);
};

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString(undefined, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  return (
    <>
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <BookOpenIcon />
            </div>

            <div>
              <h2 className="font-bold text-gray-900">
                Shared study materials
              </h2>
              <p className="text-xs text-gray-500">
                Share notes, pictures and PDFs with the room
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#302B85] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Upload size={17} />
            )}
            {uploading ? "Uploading..." : "Upload file"}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <p className="mt-3 text-xs text-gray-400">
          JPG, PNG, WebP and PDF · Maximum file size: 10 MB
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
              <Loader2 size={18} className="animate-spin" />
              Loading shared materials...
            </div>
          ) : files.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-5 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-gray-400">
                <Paperclip size={22} />
              </div>

              <h3 className="mt-3 text-sm font-semibold text-gray-800">
                No shared materials yet
              </h3>

              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-gray-500">
                Upload a picture of your notes or a PDF so everyone in this
                room can view and download it.
              </p>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 text-sm font-semibold text-[#302B85] hover:underline"
              >
                Share the first file
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {files.length} {files.length === 1 ? "file" : "files"} shared
                </p>

                <button
                  type="button"
                  onClick={() => void loadFiles()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-[#302B85]"
                >
                  <RefreshCw size={13} />
                  Refresh
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {files.map((file) => {
                  const isImage = file.mime_type.startsWith("image/");

                  return (
                    <div
                      key={file.id}
                      className="overflow-hidden rounded-xl border border-gray-200 bg-white"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedFile(file)}
                        className="block w-full text-left"
                      >
                        {isImage && file.signedUrl ? (
                          <div className="flex h-40 items-center justify-center overflow-hidden bg-gray-50">
                            <img
                              src={file.signedUrl}
                              alt={file.file_name}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="flex h-40 flex-col items-center justify-center gap-2 bg-gray-50 text-gray-400">
                            {isImage ? (
                              <ImageIcon size={34} />
                            ) : (
                              <FileText size={34} />
                            )}
                            <span className="text-xs font-medium">
                              PDF document
                            </span>
                          </div>
                        )}

                        <div className="p-3">
                          <p className="truncate text-sm font-semibold text-gray-800">
                            {file.file_name}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {formatFileSize(file.file_size)} ·{" "}
                            {file.uploaded_by === currentUserId
                              ? "Uploaded by you"
                              : "Uploaded by a room member"}
                          </p>

                          <p className="mt-1 text-xs text-gray-400">
                            {formatDate(file.created_at)}
                          </p>
                        </div>
                      </button>

                     <div className="flex items-center justify-between border-t border-gray-100 px-3 py-2">
  <button
    type="button"
    onClick={() => setSelectedFile(file)}
    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#302B85] hover:underline"
  >
    <Eye size={14} />
    Preview
  </button>

  <div className="flex items-center gap-3">
    {(file.uploaded_by === currentUserId || isHost) && (
      <button
        type="button"
        onClick={() => void handleDelete(file)}
        disabled={deletingFileId === file.id}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
      >
        {deletingFileId === file.id ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <Trash2 size={14} />
        )}
        Delete
      </button>
    )}

    <button
      type="button"
      onClick={() => void handleDownload(file)}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-[#302B85]"
    >
      <Download size={14} />
      Download
    </button>
  </div>
</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {selectedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
          onClick={() => setSelectedFile(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-gray-900">
                  {selectedFile.file_name}
                </h3>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatFileSize(selectedFile.file_size)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownload(selectedFile)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#302B85] px-3 py-2 text-xs font-semibold text-white hover:bg-[#25216b]"
                >
                  <Download size={14} />
                  Download
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                  aria-label="Close preview"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <div className="min-h-[300px] flex-1 overflow-auto bg-gray-100 p-3 sm:p-5">
              {!selectedFile.signedUrl ? (
                <div className="flex h-64 items-center justify-center text-sm text-gray-500">
                  Preview unavailable. Try downloading the file.
                </div>
              ) : selectedFile.mime_type.startsWith("image/") ? (
                <div className="flex min-h-[300px] items-center justify-center">
                  <img
                    src={selectedFile.signedUrl}
                    alt={selectedFile.file_name}
                    className="max-h-[75vh] max-w-full object-contain"
                  />
                </div>
              ) : (
                <iframe
                  src={selectedFile.signedUrl}
                  title={selectedFile.file_name}
                  className="h-[75vh] w-full rounded-lg bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function BookOpenIcon() {
  return <FileText size={21} />;
}
