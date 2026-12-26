
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGroqClient } from "@/lib/ai/groq";
import { getAccountStatus } from "@/lib/supabase/account-status";

const VISION_MODEL = "qwen/qwen3.8-27b";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ noteFileId: string }> }
) {
  try {
    const { noteFileId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to continue." },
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

    const { data: noteFile, error: fileError } = await supabase
      .from("note_files")
      .select("id, original_name, storage_path, mime_type")
      .eq("id", noteFileId)
      .eq("user_id", user.id)
      .single();

    if (fileError || !noteFile) {
      return NextResponse.json(
        { error: "Note file not found." },
        { status: 404 }
      );
    }

    if (!noteFile.mime_type.startsWith("image/")) {
      return NextResponse.json(
        { error: "This test currently supports images only." },
        { status: 400 }
      );
    }

    const { data: imageFile, error: downloadError } =
      await supabase.storage
        .from("student-notes")
        .download(noteFile.storage_path);

    if (downloadError || !imageFile) {
      return NextResponse.json(
        { error: "Unable to download the uploaded image." },
        { status: 500 }
      );
    }

    const imageBuffer = Buffer.from(
      await imageFile.arrayBuffer()
    );

    const base64Image = imageBuffer.toString("base64");
    const imageUrl = `data:${noteFile.mime_type};base64,${base64Image}`;

    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: VISION_MODEL,
      temperature: 0.1,
      max_tokens: 2500,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `
You are BRINLO's handwritten academic notes reader.

Carefully examine this uploaded handwritten note.

Your tasks:

1. Transcribe as much handwriting as you can accurately read.
2. Preserve the original meaning.
3. Organise the recognised text into headings, paragraphs and bullet points where appropriate.
4. Identify important definitions, concepts and formulas.
5. Do not invent missing words or guess unclear sentences.
6. Mark uncertain words as [unclear].
7. At the end, provide a short reading-quality assessment:
   - Is the handwriting readable?
   - Which parts are difficult to recognise?
   - Should the student upload a clearer image?

Be honest. Accuracy is more important than producing a complete transcription.
`,
            },
            {
              type: "image_url",
              image_url: {
                url: imageUrl,
              },
            },
          ],
        },
      ],
    });

    const result =
      completion.choices[0]?.message?.content;

    return NextResponse.json({
      success: true,
      fileName: noteFile.original_name,
      model: VISION_MODEL,
      recognisedText:
        typeof result === "string" ? result : "",
    });
  } catch (error: unknown) {
    console.error("AI Notes test error:", error);

    const message =
      error instanceof Error ? error.message : "";

    if (
      message.includes("429") ||
      message.toLowerCase().includes("rate limit")
    ) {
      return NextResponse.json(
        {
          error:
            "AI reading is temporarily busy. Please try again later.",
          code: "RATE_LIMITED",
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: "Unable to read this note right now." },
      { status: 500 }
    );
  }
}
