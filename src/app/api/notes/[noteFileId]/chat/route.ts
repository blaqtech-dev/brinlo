
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getGroqClient, GROQ_MODEL } from "@/lib/ai/groq";
import { getAccountStatus } from "@/lib/supabase/account-status";

type RouteContext = {
  params: Promise<{ noteFileId: string }>;
};

export async function POST(
  request: Request,
  { params }: RouteContext
) {
  let conversationId: string | null = null;

  try {
    const { noteFileId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to chat with your notes." },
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

    const body = await request.json();
    const message =
      typeof body.message === "string" ? body.message.trim() : "";

    const requestedConversationId =
      typeof body.conversationId === "string"
        ? body.conversationId
        : null;

    if (!message || message.length > 4000) {
      return NextResponse.json(
        { error: "Enter a question of up to 4,000 characters." },
        { status: 400 }
      );
    }

    // Verify ownership of the uploaded note.
    const { data: noteFile, error: fileError } = await supabase
      .from("note_files")
      .select("id, original_name, processing_status")
      .eq("id", noteFileId)
      .eq("user_id", user.id)
      .single();

    if (fileError || !noteFile) {
      return NextResponse.json(
        { error: "Note file not found." },
        { status: 404 }
      );
    }

    // Load the student's saved and corrected note pages.
    const { data: pages, error: pagesError } = await supabase
      .from("note_pages")
      .select(
        "page_number, extracted_text, structured_notes, key_concepts, uncertain_parts, recognition_status"
      )
      .eq("note_file_id", noteFileId)
      .eq("user_id", user.id)
      .order("page_number", { ascending: true });

    if (pagesError) {
      throw pagesError;
    }

    if (!pages || pages.length === 0) {
      return NextResponse.json(
        { error: "This note has not been processed yet. Please read it first." },
        { status: 400 }
      );
    }

    // Verify an existing conversation or create a new one.
    if (requestedConversationId) {
      const { data: existingConversation, error: conversationError } =
        await supabase
          .from("note_chat_conversations")
          .select("id")
          .eq("id", requestedConversationId)
          .eq("note_file_id", noteFileId)
          .eq("user_id", user.id)
          .single();

      if (conversationError || !existingConversation) {
        return NextResponse.json(
          { error: "Conversation not found." },
          { status: 404 }
        );
      }

      conversationId = existingConversation.id;
    } else {
      const { data: newConversation, error: createError } =
        await supabase
          .from("note_chat_conversations")
          .insert({
            user_id: user.id,
            note_file_id: noteFileId,
            title: message.slice(0, 70),
          })
          .select("id")
          .single();

      if (createError || !newConversation) {
        throw createError || new Error("Unable to create conversation.");
      }

      conversationId = newConversation.id;
    }

    // Load recent conversation history.
    const { data: previousMessages, error: historyError } =
      await supabase
        .from("note_chat_messages")
        .select("role, content")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(10);

    if (historyError) {
      throw historyError;
    }

    const history = (previousMessages ?? []).reverse();

    // Build page-labelled context using the corrected saved notes.
    const pageContext = pages
      .map((page) => {
        const content = [
          page.extracted_text
            ? `TRANSCRIPTION:\n${page.extracted_text}`
            : "",
          page.structured_notes
            ? `STRUCTURED NOTES:\n${page.structured_notes}`
            : "",
          Array.isArray(page.key_concepts) &&
          page.key_concepts.length > 0
            ? `KEY CONCEPTS:\n${page.key_concepts.join(", ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        return `PAGE ${page.page_number}\n${content}`;
      })
      .filter((content) => content.trim().length > 0)
      .join("\n\n--------------------\n\n")
      .slice(0, 24000);

    if (!pageContext.trim()) {
      return NextResponse.json(
        { error: "No readable text was found in this note." },
        { status: 400 }
      );
    }

    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      temperature: 0.3,
      max_tokens: 1400,
      messages: [
        {
          role: "system",
          content: `
You are BRINLO's AI Notes Tutor.

You are helping a student understand their own uploaded handwritten notes.

UPLOADED FILE:
${noteFile.original_name}

STUDENT'S SAVED NOTES:
${pageContext}

IMPORTANT RULES:
- Base your answers primarily on the uploaded notes above.
- The saved transcription and structured notes may contain corrections made by the student. Treat those corrections as authoritative.
- Explain concepts clearly and simply, like a patient university tutor.
- Use examples when they help the student understand.
- Do not invent content and pretend it came from the notes.
- If the notes do not contain enough information to answer, say so clearly.
- You may give a general explanation when useful, but identify it as additional explanation rather than content directly found in the notes.
- Include page references such as [Page 1] whenever you use information from a page.
- Never invent page numbers.
- If a formula or statement in the notes is unclear, explain that it may need checking.
- Do not claim that you can see details that are not present in the saved text.
`,
        },
        ...history.map((item) => ({
          role: item.role as "user" | "assistant",
          content: item.content,
        })),
        {
          role: "user" as const,
          content: message,
        },
      ],
    });

    const answer = completion.choices[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("The AI did not return an answer.");
    }

    const pageReferences = pages
      .filter((page) => page.extracted_text || page.structured_notes)
      .map((page) => page.page_number);

    // Save the student's question.
    const { error: userMessageError } = await supabase
      .from("note_chat_messages")
      .insert({
        conversation_id: conversationId,
        role: "user",
        content: message,
      });

    if (userMessageError) {
      throw userMessageError;
    }

    // Save the AI response and its available page references.
    const { error: assistantMessageError } = await supabase
      .from("note_chat_messages")
      .insert({
        conversation_id: conversationId,
        role: "assistant",
        content: answer,
        page_references: pageReferences,
      });

    if (assistantMessageError) {
      throw assistantMessageError;
    }

    await supabase
      .from("note_chat_conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("user_id", user.id);

    return NextResponse.json({
      success: true,
      conversationId,
      answer,
      pageReferences,
    });
  } catch (error) {
    console.error("AI Notes Chat error:", error);

    const message =
      error instanceof Error ? error.message : "";

    if (
      message.includes("429") ||
      message.toLowerCase().includes("rate limit")
    ) {
      return NextResponse.json(
        { error: "The AI is temporarily busy. Please try again shortly." },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: "Unable to answer your question right now. Please try again." },
      { status: 500 }
    );
  }
}
