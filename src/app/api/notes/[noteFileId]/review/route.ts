
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";

type RouteContext = {
  params: Promise<{ noteFileId: string }>;
};

export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { noteFileId } = await params;
    const supabase = await createClient();

    // Verify the logged-in user.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to review your notes." },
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

    // Validate the submitted corrections.
    const body = await request.json();

    if (
      typeof body.transcription !== "string" ||
      typeof body.structuredNotes !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid review content." },
        { status: 400 }
      );
    }

    if (
      body.transcription.length > 100000 ||
      body.structuredNotes.length > 100000
    ) {
      return NextResponse.json(
        { error: "Your corrections are too long." },
        { status: 400 }
      );
    }

    // Verify ownership of the uploaded note.
    const { data: noteFile, error: fileError } = await supabase
      .from("note_files")
      .select("id")
      .eq("id", noteFileId)
      .eq("user_id", user.id)
      .single();

    if (fileError || !noteFile) {
      return NextResponse.json(
        { error: "Note file not found." },
        { status: 404 }
      );
    }

    // Save the student's corrected content.
    const { data: page, error: updateError } = await supabase
      .from("note_pages")
      .update({
        extracted_text: body.transcription,
        structured_notes: body.structuredNotes,
        recognition_status: "completed",
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("note_file_id", noteFileId)
      .eq("user_id", user.id)
      .eq("page_number", 1)
      .select("id")
      .maybeSingle();

    if (updateError) {
      throw updateError;
    }

    if (!page) {
      return NextResponse.json(
        { error: "No processed note page was found to review." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your corrections have been saved.",
    });
  } catch (error) {
    console.error("Note review error:", error);

    return NextResponse.json(
      { error: "Unable to save your corrections. Please try again." },
      { status: 500 }
    );
  }
}
