
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bookmark,
  BookOpen,
  FileText,
  Loader2,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SavedMaterial = {
  id: string;
  title: string;
  description: string | null;
  course_name: string | null;
  course_code: string | null;
  department: string | null;
  material_type: string;
  created_at: string;
};

const supabase = createClient();

export default function SavedMaterialsPage() {
  const [materials, setMaterials] = useState<SavedMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");

  const loadSavedMaterials = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to view your saved materials.");
      }

      const { data: savedData, error: savedError } = await supabase
        .from("saved_materials")
        .select("material_id")
        .eq("user_id", user.id);

      if (savedError) throw savedError;

      const materialIds = (savedData ?? []).map(
        (item) => item.material_id
      );

      if (materialIds.length === 0) {
        setMaterials([]);
        return;
      }

      const { data, error } = await supabase
        .from("shared_materials")
        .select(
          "id, title, description, course_name, course_code, department, material_type, created_at"
        )
        .in("id", materialIds)
        .eq("visibility", "public")
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (error) throw error;

      setMaterials((data ?? []) as SavedMaterial[]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load your saved materials."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSavedMaterials();
  }, [loadSavedMaterials]);

  async function removeSavedMaterial(materialId: string) {
    setRemovingId(materialId);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to manage saved materials.");
      }

      const { error } = await supabase
        .from("saved_materials")
        .delete()
        .eq("user_id", user.id)
        .eq("material_id", materialId);

      if (error) throw error;

      setMaterials((previous) =>
        previous.filter((material) => material.id !== materialId)
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to remove this material."
      );
    } finally {
      setRemovingId(null);
    }
  }

  async function openSharedPdf(materialId: string) {
    try {
      const response = await fetch(
        `/api/shared-materials/${materialId}/file`
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to open this PDF.");
      }

      window.open(result.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to open this PDF."
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-5 py-9 sm:px-8">
      <div className="mb-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#302B85]/10 px-3 py-1.5 text-xs font-semibold text-[#302B85]">
          <Bookmark size={15} />
          Your personal collection
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Saved Materials
        </h1>

        <p className="mt-2 max-w-2xl text-sm text-gray-500 sm:text-base">
          Keep your favourite study materials in one place and revisit
          them whenever you need them.
        </p>
      </div>

      <div className="mb-5">
        <h2 className="font-bold text-gray-900">Your bookmarks</h2>
        <p className="mt-1 text-sm text-gray-500">
          {materials.length} saved material
          {materials.length === 1 ? "" : "s"}
        </p>
      </div>

      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
          <button
            type="button"
            onClick={loadSavedMaterials}
            className="ml-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2 className="animate-spin text-[#302B85]" size={26} />
        </div>
      ) : materials.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-16 text-center">
          <BookOpen className="mx-auto mb-4 text-gray-300" size={40} />

          <h3 className="font-semibold text-gray-800">
            No saved materials yet
          </h3>

          <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
            When you bookmark materials from the Shared Learning Materials
            page, they will appear here for easy access.
          </p>

          <a
            href="/shared-materials"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#302B85] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b]"
          >
            Explore materials
          </a>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {materials.map((material) => (
            <div
              key={material.id}
              className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[#302B85]/30 hover:shadow-sm"
            >
              <div className="mb-4 flex items-start justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
                  <FileText size={22} />
                </div>

                <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                  {material.material_type.replaceAll("_", " ")}
                </span>
              </div>

              <h3 className="font-semibold text-gray-900">
                {material.title}
              </h3>

              {material.course_name && (
                <p className="mt-2 text-sm font-medium text-[#302B85]">
                  {material.course_name}
                  {material.course_code && ` · ${material.course_code}`}
                </p>
              )}

              {material.description && (
                <p className="mt-3 line-clamp-3 text-sm leading-6 text-gray-500">
                  {material.description}
                </p>
              )}

              {material.department && (
                <p className="mt-3 text-xs text-gray-500">
                  Department: {material.department}
                </p>
              )}

              <div className="mt-5 border-t border-gray-100 pt-3 text-xs text-gray-400">
                Shared on{" "}
                {new Date(material.created_at).toLocaleDateString()}
              </div>

              <button
                type="button"
                onClick={() => openSharedPdf(material.id)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b]"
              >
                <FileText size={16} />
                Open PDF
              </button>

              <button
                type="button"
                onClick={() => removeSavedMaterial(material.id)}
                disabled={removingId === material.id}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
              >
                {removingId === material.id ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}
                {removingId === material.id
                  ? "Removing..."
                  : "Remove bookmark"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
