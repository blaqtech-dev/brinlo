
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  BookOpen,
  FileText,
  Loader2,
  Filter,
  GraduationCap,
  Bookmark,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SharedMaterial = {
  id: string;
  title: string;
  document_id: string;
  description: string | null;
  course_name: string | null;
  course_code: string | null;
  department: string | null;
  material_type: string;
  tags: string[];
  created_at: string;
};

const materialTypes = [
  { value: "all", label: "All materials" },
  { value: "lecture_notes", label: "Lecture notes" },
  { value: "study_guide", label: "Study guides" },
  { value: "textbook", label: "Textbooks" },
  { value: "past_question", label: "Past questions" },
  { value: "assignment", label: "Assignments" },
  { value: "other", label: "Others" },
];

const supabase = createClient();

export default function SharedMaterialsPage() {
  const [materials, setMaterials] = useState<SharedMaterial[]>([]);
  const [savedMaterialIds, setSavedMaterialIds] = useState<string[]>([]);
  const [savingMaterialIds, setSavingMaterialIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [selectedType, setSelectedType] = useState("all");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [bookmarkError, setBookmarkError] = useState("");

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase
      .from("shared_materials")
      .select(
        "id, document_id, title, description, course_name, course_code, department, material_type, tags, created_at"
      )
      .eq("visibility", "public")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    if (error) {
      setErrorMessage("Unable to load shared materials. Please try again.");
      setMaterials([]);
      setLoading(false);
      return;
    }

    setMaterials((data ?? []) as SharedMaterial[]);

    // Load the current student's saved materials.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: savedData, error: savedError } = await supabase
        .from("saved_materials")
        .select("material_id")
        .eq("user_id", user.id);

      if (savedError) {
        setBookmarkError("Unable to load your saved materials.");
      } else {
        setSavedMaterialIds(
          (savedData ?? []).map((item) => item.material_id)
        );
      }
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  const departments = [
    "all",
    ...Array.from(
      new Set(
        materials
          .map((material) => material.department)
          .filter((department): department is string => Boolean(department))
      )
    ),
  ];

  const filteredMaterials = materials.filter((material) => {
    const searchText = search.toLowerCase().trim();

    const matchesSearch =
      !searchText ||
      material.title.toLowerCase().includes(searchText) ||
      material.course_name?.toLowerCase().includes(searchText) ||
      material.course_code?.toLowerCase().includes(searchText) ||
      material.department?.toLowerCase().includes(searchText) ||
      material.tags?.some((tag) => tag.toLowerCase().includes(searchText));

    const matchesType =
      selectedType === "all" || material.material_type === selectedType;

    const matchesDepartment =
      selectedDepartment === "all" ||
      material.department === selectedDepartment;

    return matchesSearch && matchesType && matchesDepartment;
  });

  function formatMaterialType(type: string) {
    return (
      materialTypes.find((item) => item.value === type)?.label || "Other"
    );
  }

  async function toggleSavedMaterial(materialId: string) {
    if (savingMaterialIds.includes(materialId)) return;

    setBookmarkError("");
    setSavingMaterialIds((previous) => [...previous, materialId]);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in to save learning materials.");
      }

      const isSaved = savedMaterialIds.includes(materialId);

      if (isSaved) {
        const { error } = await supabase
          .from("saved_materials")
          .delete()
          .eq("user_id", user.id)
          .eq("material_id", materialId);

        if (error) throw error;

        setSavedMaterialIds((previous) =>
          previous.filter((id) => id !== materialId)
        );
      } else {
        const { error } = await supabase
          .from("saved_materials")
          .insert({
            user_id: user.id,
            material_id: materialId,
          });

        if (error) throw error;

        setSavedMaterialIds((previous) => [...previous, materialId]);
      }
    } catch (error) {
      setBookmarkError(
        error instanceof Error
          ? error.message
          : "Unable to update your saved materials."
      );
    } finally {
      setSavingMaterialIds((previous) =>
        previous.filter((id) => id !== materialId)
      );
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
          <GraduationCap size={15} />
          BRINLO Learning Community
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Shared Learning Materials
        </h1>

        <p className="mt-2 max-w-2xl text-sm text-gray-500 sm:text-base">
          Discover study materials shared by other students and build your
          personal learning library.
        </p>
      </div>

      <div className="mb-7 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="relative">
          <Search
            size={19}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title, course name, course code or tag..."
            className="w-full rounded-xl border border-gray-200 py-3 pl-11 pr-4 text-sm outline-none transition focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-gray-600">
              <Filter size={14} />
              Material type
            </label>

            <select
              value={selectedType}
              onChange={(event) => setSelectedType(event.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
            >
              {materialTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-gray-600">
              Department
            </label>

            <select
              value={selectedDepartment}
              onChange={(event) => setSelectedDepartment(event.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
            >
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department === "all" ? "All departments" : department}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {bookmarkError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {bookmarkError}
        </div>
      )}

      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-gray-900">Explore materials</h2>
          <p className="mt-1 text-sm text-gray-500">
            {filteredMaterials.length} material
            {filteredMaterials.length === 1 ? "" : "s"} available
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center rounded-xl border border-gray-200 bg-white py-16">
          <Loader2 className="animate-spin text-[#302B85]" size={26} />
        </div>
      ) : errorMessage ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {errorMessage}

          <button
            type="button"
            onClick={loadMaterials}
            className="ml-2 font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : filteredMaterials.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-16 text-center">
          <BookOpen className="mx-auto mb-4 text-gray-300" size={38} />

          <h3 className="font-semibold text-gray-800">
            No materials found
          </h3>

          <p className="mt-2 text-sm text-gray-500">
            Try another search or filter. Shared materials will appear here
            when students publish them.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredMaterials.map((material) => {
            const isSaved = savedMaterialIds.includes(material.id);
            const isSaving = savingMaterialIds.includes(material.id);

            return (
              <div
                key={material.id}
                className="rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[#302B85]/30 hover:shadow-sm"
              >
                <div className="mb-4 flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
                    <FileText size={22} />
                  </div>

                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                    {formatMaterialType(material.material_type)}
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

                {material.tags?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {material.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-600"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-5 border-t border-gray-100 pt-3 text-xs text-gray-400">
                  Shared on{" "}
                  {new Date(material.created_at).toLocaleDateString()}
                </div>

                <button
                  type="button"
                  onClick={() => toggleSavedMaterial(material.id)}
                  disabled={isSaving}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                    isSaved
                      ? "border-[#302B85]/20 bg-[#302B85]/10 text-[#302B85] hover:bg-[#302B85]/15"
                      : "border-gray-200 bg-white text-gray-700 hover:border-[#302B85] hover:text-[#302B85]"
                  }`}
                >
                  {isSaving ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Bookmark size={16} fill={isSaved ? "currentColor" : "none"} />
                  )}
                  {isSaving ? "Please wait..." : isSaved ? "Saved" : "Save material"}
                </button>

                <button
                  type="button"
                  onClick={() => openSharedPdf(material.id)}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#302B85] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216b]"
                >
                  <FileText size={16} />
                  Open PDF
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
