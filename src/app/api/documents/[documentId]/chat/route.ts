
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAccountStatus } from "@/lib/supabase/account-status";
type RouteContext = {
  params: Promise<{ documentId: string }>;
};

// GET: Load all conversations and the selected conversation's messages.
export async function GET(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { documentId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to view your conversations." },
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
    // Verify that this PDF belongs to the logged-in student.
    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    // Retrieve every conversation belonging to this PDF.
    const { data: sessions, error: sessionsError } = await supabase
      .from("document_chat_sessions")
      .select("id, title, created_at")
      .eq("document_id", document.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (sessionsError) {
      throw sessionsError;
    }

    const conversations = sessions ?? [];

    // Use the requested conversation, or default to the newest one.
    const requestedSessionId = new URL(request.url).searchParams.get(
      "sessionId"
    );

    let selectedSession = requestedSessionId
      ? conversations.find((session) => session.id === requestedSessionId)
      : conversations[0];

    // A requested conversation must belong to this PDF and user.
    if (requestedSessionId && !selectedSession) {
      return NextResponse.json(
        { error: "Conversation not found or access denied." },
        { status: 404 }
      );
    }

    if (!selectedSession) {
      return NextResponse.json({
        success: true,
        sessionId: null,
        sessions: conversations,
        messages: [],
      });
    }

    // Load only the messages for the selected conversation.
    const { data: messages, error: messagesError } = await supabase
      .from("document_chat_messages")
      .select("id, role, content, sources, created_at")
      .eq("session_id", selectedSession.id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (messagesError) {
      throw messagesError;
    }

    return NextResponse.json({
      success: true,
      sessionId: selectedSession.id,
      selectedSession,
      sessions: conversations,
      messages: (messages ?? []).map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        sources: message.sources ?? [],
        createdAt: message.created_at,
      })),
    });
  } catch (error) {
    console.error("Loading BRINLO conversations:", error);

    return NextResponse.json(
      { error: "Could not load your conversations." },
      { status: 500 }
    );
  }
}

// POST: Create a fresh conversation for this PDF.
export async function POST(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { documentId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to create a conversation." },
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

    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    const { data: session, error: createError } = await supabase
      .from("document_chat_sessions")
      .insert({
        document_id: document.id,
        user_id: user.id,
        title: "New conversation",
      })
      .select("id, title, created_at")
      .single();

    if (createError || !session) {
      console.error("Creating BRINLO conversation:", createError);
      throw createError ?? new Error("Conversation was not created.");
    }

    return NextResponse.json({
      success: true,
      session,
    });
  } catch (error) {
    console.error("Creating BRINLO conversation:", error);

    return NextResponse.json(
      { error: "Could not create a new conversation." },
      { status: 500 }
    );
  }
}

// DELETE: Delete only the selected conversation and its messages.
export async function DELETE(
  request: Request,
  { params }: RouteContext
) {
  try {
    const { documentId } = await params;
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please log in to delete a conversation." },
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

    const sessionId = new URL(request.url).searchParams.get("sessionId");

    if (!sessionId) {
      return NextResponse.json(
        { error: "Please select a conversation to delete." },
        { status: 400 }
      );
    }

    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .single();

    if (documentError || !document) {
      return NextResponse.json(
        { error: "Document not found or access denied." },
        { status: 404 }
      );
    }

    // Confirm that the selected conversation belongs to this PDF and user.
    const { data: session, error: sessionError } = await supabase
      .from("document_chat_sessions")
      .select("id")
      .eq("id", sessionId)
      .eq("document_id", document.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      throw sessionError;
    }

    if (!session) {
      return NextResponse.json(
        { error: "Conversation not found or access denied." },
        { status: 404 }
      );
    }

    // Delete messages first, then the selected conversation.
    const { error: messagesError } = await supabase
      .from("document_chat_messages")
      .delete()
      .eq("session_id", session.id)
      .eq("user_id", user.id);

    if (messagesError) {
      throw messagesError;
    }

    const { error: deleteError } = await supabase
      .from("document_chat_sessions")
      .delete()
      .eq("id", session.id)
      .eq("document_id", document.id)
      .eq("user_id", user.id);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      success: true,
      message: "Conversation deleted successfully.",
    });
  } catch (error) {
    console.error("Deleting BRINLO conversation:", error);

    return NextResponse.json(
      { error: "Could not delete this conversation. Please try again." },
      { status: 500 }
    );
  }
}
