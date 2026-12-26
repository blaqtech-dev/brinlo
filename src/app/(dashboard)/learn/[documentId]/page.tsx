
import { redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import PdfTutorChat from "@/components/ai/pdf-tutor-chat";
import { connection } from "next/server";
import { Suspense } from "react";

export default function LearnPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex h-dvh w-full items-center justify-center bg-white">
          <p className="text-sm text-gray-500">
            Loading your BRINLO AI Tutor...
          </p>
        </main>
      }
    >
      <LearnPageContent params={params} />
    </Suspense>
  );
}

async function LearnPageContent({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  await connection();

  const { documentId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: document, error } = await supabase
    .from("documents")
    .select("id, title, processing_status")
    .eq("id", documentId)
    .eq("user_id", user.id)
    .single();

  if (error || !document) {
    redirect("/library");
  }

  if (document.processing_status !== "completed") {
    return (
      <main className="flex min-h-dvh w-full items-center justify-center bg-[#FAFAFC] px-5 py-10">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
          <BookOpen
            className="mx-auto mb-4 text-[#302B85]"
            size={36}
          />

          <h1 className="text-xl font-semibold text-gray-900">
            Your PDF is not ready yet
          </h1>

          <p className="mt-3 text-sm leading-7 text-gray-500">
            Please wait until BRINLO finishes processing this document
            before using the AI tutor.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="h-dvh w-full overflow-hidden bg-white">
      <PdfTutorChat
        documentId={document.id}
        documentTitle={document.title}
      />
    </main>
  );
}
