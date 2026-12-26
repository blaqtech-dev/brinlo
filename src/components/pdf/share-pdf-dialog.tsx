
"use client";

import { useState } from "react";
import { X, Share2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SharePdfDialogProps = {
  document: {
    id: string;
    title: string;
  };
  onClose: () => void;
  onSuccess: () => void;
};

export default function SharePdfDialog({
  document,
  onClose,
  onSuccess,
}: SharePdfDialogProps) {
  const supabase = createClient();

  const [title, setTitle] = useState(document.title);
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [department, setDepartment] = useState("");
  const [description, setDescription] = useState("");
  const [materialType, setMaterialType] = useState("lecture_notes");
  const [tags, setTags] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in before sharing a material.");
      }

      const materialData = {
        owner_id: user.id,
        document_id: document.id,
        note_collection_id: null,
        title: title.trim(),
        course_name: courseName.trim() || null,
        course_code: courseCode.trim().toUpperCase() || null,
        department: department.trim() || null,
        description: description.trim() || null,
        material_type: materialType,
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        visibility,
        status: visibility === "public" ? "published" : "draft",
      };

      // Check whether this PDF already has a shared listing.
      const { data: existing, error: lookupError } = await supabase
        .from("shared_materials")
        .select("id")
        .eq("document_id", document.id)
        .eq("owner_id", user.id)
        .maybeSingle();

      if (lookupError) {
        throw new Error(lookupError.message);
      }

      if (existing) {
        const { error: updateError } = await supabase
          .from("shared_materials")
          .update(materialData)
          .eq("id", existing.id);

        if (updateError) {
          throw new Error(updateError.message);
        }
      } else {
        const { error: insertError } = await supabase
          .from("shared_materials")
          .insert(materialData);

        if (insertError) {
          throw new Error(insertError.message);
        }
      }

      onSuccess();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to share this PDF. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-[#302B85]">
              <Share2 size={19} />
              <h2 className="font-bold text-gray-900">Share study material</h2>
            </div>

            <p className="mt-1 text-sm text-gray-500">
              Help other students learn from your PDF.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close dialog"
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Material title
            </label>

            <input
              required
              maxLength={150}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
              placeholder="Enter material title"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">
                Course name
              </label>

              <input
                value={courseName}
                onChange={(event) => setCourseName(event.target.value)}
                maxLength={120}
                className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
                placeholder="e.g. Introduction to Accounting"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">
                Course code
              </label>

              <input
                value={courseCode}
                onChange={(event) => setCourseCode(event.target.value)}
                maxLength={30}
                className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm uppercase outline-none focus:border-[#302B85]"
                placeholder="e.g. ACC 201"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Department
            </label>

            <input
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              maxLength={120}
              className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
              placeholder="e.g. Accounting"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Material type
            </label>

            <select
              value={materialType}
              onChange={(event) => setMaterialType(event.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
            >
              <option value="lecture_notes">Lecture notes</option>
              <option value="study_guide">Study guide</option>
              <option value="textbook">Textbook</option>
              <option value="past_question">Past questions</option>
              <option value="assignment">Assignment</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Description
            </label>

            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
              placeholder="Briefly describe what students will find in this material..."
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Tags
            </label>

            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              maxLength={300}
              className="w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
              placeholder="e.g. accounting, revision, examination"
            />

            <p className="mt-1 text-xs text-gray-400">
              Separate tags with commas.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
              Who can access this material?
            </label>

            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#302B85]"
            >
              <option value="public">
                Public — discoverable by BRINLO students
              </option>
              <option value="private">
                Private — only visible to me
              </option>
            </select>

            <p className="mt-2 text-xs leading-5 text-gray-500">
              Public sharing makes this PDF accessible to other BRINLO
              students. Your original PDF remains in your private library.
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#302B85] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Share2 size={16} />
              )}

              {saving
                ? "Saving..."
                : visibility === "public"
                  ? "Publish material"
                  : "Save privately"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
