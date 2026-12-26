
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FolderPlus,
  FolderOpen,
  FileText,
  Plus,
  Loader2,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type NoteCollection = {
  id: string;
  title: string;
  description: string | null;
  created_at: string;
};

export default function NotesPage() {
  const supabase = createClient();

  const [collections, setCollections] = useState<NoteCollection[]>([]);
  const [fileCounts, setFileCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const loadCollections = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in again to access your notes.");
      setLoading(false);
      return;
    }

    const { data, error: collectionError } = await supabase
      .from("note_collections")
      .select("id, title, description, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (collectionError) {
      setError("Unable to load your note collections.");
      setLoading(false);
      return;
    }

    const items = (data ?? []) as NoteCollection[];
    setCollections(items);

    if (items.length > 0) {
      const { data: files } = await supabase
        .from("note_files")
        .select("collection_id")
        .eq("user_id", user.id);

      const counts: Record<string, number> = {};

      for (const file of files ?? []) {
        counts[file.collection_id] =
          (counts[file.collection_id] ?? 0) + 1;
      }

      setFileCounts(counts);
    } else {
      setFileCounts({});
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  async function createCollection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) return;

    setCreating(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in again.");
      setCreating(false);
      return;
    }

    const { error: insertError } = await supabase
      .from("note_collections")
      .insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim() || null,
      });

    if (insertError) {
      setError(insertError.message);
      setCreating(false);
      return;
    }

    setTitle("");
    setDescription("");
    setShowForm(false);
    setCreating(false);

    await loadCollections();
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-600 dark:text-indigo-400">
            <FileText size={17} />
            BRINLO AI Notes
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
            Your study notes
          </h1>

          <p className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
            Organise your lecture notes, upload your materials and
            understand them better with AI.
          </p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus size={18} />
          New collection
        </button>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={createCollection}
          className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900"
        >
          <div>
            <h2 className="font-semibold text-gray-900 dark:text-white">
              Create a note collection
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Give your collection a subject or course name.
            </p>
          </div>

          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Accounting 201"
            maxLength={100}
            required
            className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
          />

          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Description (optional)"
            maxLength={300}
            rows={3}
            className="w-full resize-none rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-indigo-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={creating || !title.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating && <Loader2 size={16} className="animate-spin" />}
              Create collection
            </button>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Your collections
          </h2>
          <span className="text-sm text-gray-500">
            {collections.length} collections
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-indigo-600" size={28} />
          </div>
        ) : collections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 px-6 py-16 text-center dark:border-gray-700">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
              <FolderPlus size={27} />
            </div>

            <h3 className="font-semibold text-gray-900 dark:text-white">
              No note collections yet
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">
              Create your first collection to start organising your
              lecture notes and study materials.
            </p>

            <button
              onClick={() => setShowForm(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus size={17} />
              Create your first collection
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          
{collections.map((collection) => (
  <Link
    key={collection.id}
    href={`/notes/${collection.id}`}
    className="group block cursor-pointer rounded-2xl border border-gray-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:hover:border-indigo-700"
  >
    <div className="mb-5 flex items-start justify-between">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
        <FolderOpen size={22} />
      </div>

      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
        {fileCounts[collection.id] ?? 0} files
      </span>
    </div>

    <h3 className="font-semibold text-gray-900 dark:text-white">
      {collection.title}
    </h3>

    <p className="mt-2 min-h-10 text-sm text-gray-500 dark:text-gray-400">
      {collection.description || "Your personal study collection."}
    </p>

    <div className="mt-5 border-t border-gray-100 pt-4 text-xs text-gray-400 dark:border-gray-800">
      Created {new Date(collection.created_at).toLocaleDateString()}
    </div>

    <div className="mt-4 text-sm font-medium text-indigo-600 dark:text-indigo-400">
      Open collection →
    </div>
  </Link>
))}

          </div>
        )}
      </section>
    </main>
  );
}
