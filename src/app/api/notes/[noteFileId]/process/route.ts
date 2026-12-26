
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { readNotePage } from "@/lib/notes/read-page";
import { getAccountStatus } from "@/lib/supabase/account-status";

type RouteContext = {
  params: Promise<{ noteFileId: string }>;
};

export async function POST(
  _request: Request,
  { params }: RouteContext
) {
  const { noteFileId } = await params;

  const supabase = await createClient();

  try {
    // 1. Verify the logged-in user.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to process your notes." },
        { status: 401 }
      );
    }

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

    // 2. Confirm that this file belongs to the user.
    const { data: noteFile, error: fileError } = await supabase
      .from("note_files")
      .select(
        "id, original_name, storage_path, mime_type, processing_status"
      )
      .eq("id", noteFileId)
      .eq("user_id", user.id)
      .single();

    if (fileError || !noteFile) {
      return NextResponse.json(
        { error: "Note file not found." },
        { status: 404 }
      );
    }

    // This first version processes images only.
    if (!noteFile.mime_type?.startsWith("image/")) {
      return NextResponse.json(
        { error: "Only image files are supported at this stage." },
        { status: 400 }
      );
    }

    // 3. Check whether this image has already been processed.
    const { data: existingPage, error: existingError } = await supabase
      .from("note_pages")
      .select(
        "page_number, extracted_text, structured_notes, key_concepts, uncertain_parts, readability, needs_clearer_image, quality_reason, recognition_status"
      )
      .eq("note_file_id", noteFileId)
      .eq("user_id", user.id)
      .eq("page_number", 1)
      .maybeSingle();

    if (existingError) {
      throw existingError;
    }

    if (
      existingPage &&
      ["completed", "needs_review"].includes(
        existingPage.recognition_status
      )
    ) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        fileName: noteFile.original_name,
        page: existingPage,
      });
    }

    // 4. Mark the file as processing.
    const { error: statusError } = await supabase
      .from("note_files")
      .update({
        processing_status: "processing",
        processing_error: null,
      })
      .eq("id", noteFileId)
      .eq("user_id", user.id);

    if (statusError) {
      throw statusError;
    }

    // 5. Download the private image.
    const { data: imageFile, error: downloadError } =
      await supabase.storage
        .from("student-notes")
        .download(noteFile.storage_path);

    if (downloadError || !imageFile) {
      throw new Error("Unable to download the uploaded image.");
    }

    const imageBuffer = Buffer.from(
      await imageFile.arrayBuffer()
    );

    // 6. Read the image using the existing AI helper.
    const reading = await readNotePage({
      image: imageBuffer,
      mimeType: noteFile.mime_type,
      pageNumber: 1,
    });

    const recognitionStatus =
      reading.readability === "good" &&
      !reading.needsClearerImage
        ? "completed"
        : "needs_review";

    const confidence =
      reading.readability === "good"
        ? 0.95
        : reading.readability === "fair"
          ? 0.65
          : 0.25;

    // 7. Save the AI reading permanently.
    const { data: savedPage, error: saveError } = await supabase
      .from("note_pages")
      .upsert(
        {
          user_id: user.id,
          note_file_id: noteFileId,
          page_number: 1,
          extracted_text: reading.transcription,
          structured_notes: reading.structuredNotes,
          key_concepts: reading.keyConcepts,
          uncertain_parts: reading.uncertainParts,
          readability: reading.readability,
          needs_clearer_image: reading.needsClearerImage,
          quality_reason: reading.qualityReason,
          confidence,
          recognition_status: recognitionStatus,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: "note_file_id,page_number",
        }
      )
      .select()
      .single();

    if (saveError || !savedPage) {
      throw saveError || new Error("Unable to save the AI reading.");
    }

    // 8. Mark the file as completed.
    const { error: updateError } = await supabase
      .from("note_files")
      .update({
        processing_status: "completed",
        processing_error: null,
        page_count: 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", noteFileId)
      .eq("user_id", user.id);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      success: true,
      alreadyProcessed: false,
      fileName: noteFile.original_name,
      page: savedPage,
    });
  } catch (error) {
    console.error("AI note processing error:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Something went wrong while processing this note.";

    // Record the failed processing attempt.
    await supabase
      .from("note_files")
      .update({
        processing_status: "failed",
        processing_error: message.slice(0, 1000),
      })
      .eq("id", noteFileId)
      .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "");

    const isRateLimit =
      message.includes("429") ||
      message.toLowerCase().includes("rate limit");

    return NextResponse.json(
      {
        error: isRateLimit
          ? "The AI service is temporarily busy. Please try again later."
          : message,
      },
      { status: isRateLimit ? 429 : 500 }
    );
  }
}
