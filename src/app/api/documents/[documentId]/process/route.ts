
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { extractPdfText } from "@/lib/pdf/extract";
import { createDocumentChunks } from "@/lib/pdf/chunk";
import { assessPdfReadability } from "@/lib/pdf/readability";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAccountStatus } from "@/lib/supabase/account-status";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ documentId: string }> }
) {
  const { documentId } = await params;
  const supabase = await createClient();

 let authenticatedUserId: string | null = null;
let replacementStarted = false;
let adminSupabase: ReturnType<typeof createAdminClient> | null = null;

  try {
    // 1. Verify the logged-in student
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to process a PDF." },
        { status: 401 }
      );
    }

    authenticatedUserId = user.id;

    let accountStatus;

try {
  accountStatus = await getAccountStatus(user.id);
} catch {
  return NextResponse.json(
    { error: "Unable to verify account status." },
    { status: 503 }
  );
}

if (accountStatus === "suspended") {
  return NextResponse.json(
    { error: "Your account is temporarily suspended." },
    { status: 403 }
  );
}

    // 2. Find the document and verify ownership
    const { data: document, error: documentError } =
      await supabase
        .from("documents")
        .select("id, user_id, file_path")
        .eq("id", documentId)
        .eq("user_id", user.id)
        .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

   adminSupabase = createAdminClient();

    // 3. Mark the document as processing
    const { error: statusError } = await adminSupabase
      .from("documents")
      .update({ processing_status: "processing" })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (statusError) {
      throw statusError;
    }

    // 4. Download the PDF from private Supabase Storage
    const { data: pdfFile, error: downloadError } =
      await supabase.storage
        .from("student-pdfs")
        .download(document.file_path);

    if (downloadError || !pdfFile) {
      throw new Error("Could not download the uploaded PDF.");
    }

    // 5. Extract text page by page
  const fileBuffer = await pdfFile.arrayBuffer();
const extractedPages = await extractPdfText(fileBuffer);

// Check whether the extracted PDF text is readable.
const readability = assessPdfReadability(extractedPages);

console.log("PDF readability report:", readability);

if (!readability.readable) {
  await adminSupabase
    .from("documents")
    .update({ processing_status: "failed" })
    .eq("id", document.id)
    .eq("user_id", user.id);

  return NextResponse.json(
    {
      error:
        "BRINLO couldn't read this PDF clearly. Please upload a clearer, text-based PDF or a better-quality scan.",
      readability,
    },
    { status: 422 }
  );
}

const chunks = createDocumentChunks(extractedPages, {
  maxWords: 700,
  overlapWords: 100,
});

    // 7. Replace previous extracted pages and chunks
    replacementStarted = true;

    const { error: deleteChunksError } = await supabase
      .from("document_chunks")
      .delete()
      .eq("document_id", document.id)
      .eq("user_id", user.id);

    if (deleteChunksError) {
      throw deleteChunksError;
    }

    const { error: deletePagesError } = await supabase
      .from("document_pages")
      .delete()
      .eq("document_id", document.id)
      .eq("user_id", user.id);

    if (deletePagesError) {
      throw deletePagesError;
    }

    // 8. Save extracted pages in batches
    const batchSize = 100;

    for (
      let i = 0;
      i < extractedPages.length;
      i += batchSize
    ) {
      const batch = extractedPages.slice(i, i + batchSize);

      const rows = batch.map((page) => ({
        document_id: document.id,
        user_id: user.id,
        page_number: page.pageNumber,
        content: page.text,
      }));

      const { error: insertError } = await supabase
        .from("document_pages")
        .insert(rows);

      if (insertError) {
        throw insertError;
      }
    }

    // 9. Save generated chunks in batches
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);

      const rows = batch.map((chunk) => ({
        document_id: document.id,
        user_id: user.id,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        page_start: chunk.pageStart,
        page_end: chunk.pageEnd,
        token_count: chunk.tokenCount,
      }));

      const { error: insertError } = await supabase
        .from("document_chunks")
        .insert(rows);

      if (insertError) {
        throw insertError;
      }
    }

    // 10. Mark processing as completed
   const { error: updateError } = await adminSupabase
      .from("documents")
      .update({
        page_count: extractedPages.length,
        processing_status: "completed",
      })
      .eq("id", document.id)
      .eq("user_id", user.id);

    if (updateError) {
      throw updateError;
    }

    // 11. Calculate extraction statistics
    const totalCharacters = extractedPages.reduce(
      (total, page) => total + page.text.length,
      0
    );

    return NextResponse.json({
      success: true,
      message: "PDF processed and chunks generated successfully.",
      pageCount: extractedPages.length,
      extractedCharacters: totalCharacters,
      chunkCount: chunks.length,
      needsOCR: totalCharacters === 0,
    });
  } catch (error) {
    console.error("PDF processing error:", error);

    // Clean up partially replaced data after a failed run
    if (replacementStarted && authenticatedUserId) {
      const { error: chunkCleanupError } = await supabase
        .from("document_chunks")
        .delete()
        .eq("document_id", documentId)
        .eq("user_id", authenticatedUserId);

      const { error: pageCleanupError } = await supabase
        .from("document_pages")
        .delete()
        .eq("document_id", documentId)
        .eq("user_id", authenticatedUserId);

      if (chunkCleanupError || pageCleanupError) {
        console.error("PDF cleanup error:", {
          chunkCleanupError,
          pageCleanupError,
        });
      }
    }

    // Mark only this student's document as failed
  if (authenticatedUserId && adminSupabase) {
  await adminSupabase
    .from("documents")
    .update({ processing_status: "failed" })
    .eq("id", documentId)
    .eq("user_id", authenticatedUserId);
}

    return NextResponse.json(
      { error: "PDF processing failed. Please try again." },
      { status: 500 }
    );
  }
}
