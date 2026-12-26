
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  BookOpen,
  FileText,
  LoaderCircle,
  Send,
  Sparkles,
  User,
  Lightbulb,
  RefreshCw,
  Menu,
  X,
  Trash2,
  Plus,
  Library,
  MessageSquare,
} from "lucide-react";

type Source = {
  chunkIndex: number;
  pageStart: number;
  pageEnd: number;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};
type ConversationSession = {
  id: string;
  title: string;
  created_at: string;
};

type PdfTutorChatProps = {
  documentId: string;
  documentTitle: string;
};


const suggestions = [
  {
    title: "Create my Study Roadmap",
    description: "Get a clear guide to what to study and where to begin",
    prompt: "Create my study roadmap from this PDF.",
  },
];


export default function PdfTutorChat({
  documentId,
  documentTitle,
}: PdfTutorChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [error, setError] = useState("");
const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load the saved conversation when the tutor opens.
  // Load saved conversations and the selected conversation.
async function loadConversation(selectedSessionId?: string) {
  setLoadingHistory(true);
  setError("");

  try {
    const url = selectedSessionId
      ? `/api/documents/${documentId}/chat?sessionId=${encodeURIComponent(selectedSessionId)}`
      : `/api/documents/${documentId}/chat`;

    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "Could not load your conversations."
      );
    }

    setSessions(data.sessions ?? []);
    setSessionId(data.sessionId ?? null);
    setMessages(data.messages ?? []);
    setQuestion("");
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Could not load your conversation."
    );
  } finally {
    setLoadingHistory(false);
  }
}

// Load the most recent conversation when the tutor opens.
useEffect(() => {
  loadConversation();

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [documentId]);

  // Keep the latest message visible.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

 
async function sendQuestion(text: string) {
  const trimmedQuestion = text.trim();

  if (
    !trimmedQuestion ||
    loading ||
    loadingHistory ||
    deleting
  ) {
    return;
  }

  const userMessage: Message = {
    id: crypto.randomUUID(),
    role: "user",
    content: trimmedQuestion,
  };

  setMessages((previous) => [...previous, userMessage]);
setQuestion("");
setError("");
setShowUpgradePrompt(false);
setLoading(true);
  try {
    // Create a conversation if one has not been selected yet.
    let activeSessionId = sessionId;

    if (!activeSessionId) {
      const sessionResponse = await fetch(
        `/api/documents/${documentId}/chat`,
        { method: "POST" }
      );

      const sessionData = await sessionResponse.json();

      if (!sessionResponse.ok || !sessionData.success) {
        throw new Error(
          sessionData.error || "Could not create a conversation."
        );
      }

      activeSessionId = sessionData.session.id;
      setSessionId(activeSessionId);
    }

    // Send the question to the AI with its conversation ID.
    const response = await fetch(
      `/api/documents/${documentId}/ask`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: trimmedQuestion,
          sessionId: activeSessionId,
        }),
      }
    );

    const data = await response.json();

   if (!response.ok || !data.success) {
  if (data.code === "AI_DAILY_LIMIT_REACHED") {
    // Remove the question that could not be submitted.
    setMessages((previous) =>
      previous.filter((message) => message.id !== userMessage.id)
    );

    setError(
      data.upgradeRequired
        ? data.error
        : "You've reached today's AI Tutor allowance. Your questions reset at midnight (WAT)."
    );

    setShowUpgradePrompt(data.upgradeRequired === true);
    return;
  }

  throw new Error(
    data.error || "BRINLO could not answer your question."
  );
}

    if (data.sessionId) {
      setSessionId(data.sessionId);
    }

    const assistantMessage: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: data.answer,
      sources: data.sources ?? [],
    };

    setMessages((previous) => [
      ...previous,
      assistantMessage,
    ]);

    // Refresh the sidebar so the updated conversation title appears.
    await refreshSessions();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Something went wrong. Please try again."
    );
  } finally {
    setLoading(false);
  }
}


  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendQuestion(question);
  }

 async function refreshSessions() {
  try {
    const response = await fetch(
      `/api/documents/${documentId}/chat`,
      { cache: "no-store" }
    );

    const data = await response.json();

    if (response.ok && data.success) {
      setSessions(data.sessions ?? []);
    }
  } catch (err) {
    console.error("Could not refresh conversations:", err);
  }
}

async function startNewConversation() {
  setError("");

  try {
    const response = await fetch(
      `/api/documents/${documentId}/chat`,
      { method: "POST" }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Could not start a new conversation.");
    }

    setSessionId(data.session.id);
    setMessages([]);
    setQuestion("");
    setSessions((current) => [
      data.session,
      ...current.filter((item) => item.id !== data.session.id),
    ]);
    setSidebarOpen(false);
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Could not start a new conversation."
    );
  }
}


async function selectConversation(id: string) {
  if (id === sessionId) {
    setSidebarOpen(false);
    return;
  }

  await loadConversation(id);
  setSidebarOpen(false);
}


async function deleteConversation() {
  if (!deleteTargetId || deleting) return;

  const targetId = deleteTargetId;
  setDeleting(true);
  setError("");

  try {
    const response = await fetch(
      `/api/documents/${documentId}/chat?sessionId=${encodeURIComponent(targetId)}`,
      { method: "DELETE" }
    );

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "Could not delete this conversation."
      );
    }

    const remainingSessions = sessions.filter(
      (session) => session.id !== targetId
    );

    setSessions(remainingSessions);
    setShowDeleteConfirm(false);
    setDeleteTargetId(null);

    // If the deleted conversation was active, load another one.
    if (targetId === sessionId) {
      if (remainingSessions.length > 0) {
        await loadConversation(remainingSessions[0].id);
      } else {
        setSessionId(null);
        setMessages([]);
        setQuestion("");
      }
    }
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Could not delete this conversation."
    );
  } finally {
    setDeleting(false);
  }
}


  const latestAssistantIndex = messages.reduce(
    (latest, message, index) =>
      message.role === "assistant" ? index : latest,
    -1
  );

  return (
   <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-white text-gray-900">

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col border-r border-gray-200 bg-[#FAFAFC] transition-transform duration-300 md:relative md:translate-x-0 ${
          sidebarOpen
            ? "translate-x-0"
            : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Brand */}
        <div className="flex h-[72px] items-center justify-between border-b border-gray-200 px-5">
          <a href="/dashboard" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#302B85] text-white">
              <Sparkles size={19} />
            </div>

            <span className="text-lg font-bold tracking-tight text-gray-900">
              BRINLO
            </span>
          </a>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-200 md:hidden"
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        {/* Sidebar actions */}
        <div className="space-y-2 p-4">
          <button
            type="button"
            onClick={startNewConversation}
            disabled={loading || deleting}
            className="flex w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm transition hover:border-[#302B85]/40 hover:bg-[#F8F7FF] disabled:opacity-50"
          >
            <Plus size={18} className="text-[#302B85]" />
            New conversation
          </button>

          <a
            href="/library"
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-200/70 hover:text-gray-900"
          >
            <Library size={18} />
            My Library
          </a>

          <a
            href="/dashboard"
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-200/70 hover:text-gray-900"
          >
            <BookOpen size={18} />
            Dashboard
          </a>
        </div>

        {/* Current document */}
        <div className="mt-5 px-5">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
            Current study material
          </p>

          <div className="rounded-xl border border-[#E7E5F5] bg-[#F4F2FF] p-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#302B85]">
                <FileText size={18} />
              </div>

              <div className="min-w-0">
                <p className="break-words text-sm font-semibold leading-5 text-gray-800">
                  {documentTitle}
                </p>
                <p className="mt-1 text-xs text-[#655CE8]">
                  AI learning session
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Conversation status */}
      
{/* Saved conversations */}
<div className="mt-8 flex min-h-0 flex-1 flex-col px-4">
  <div className="mb-3 flex items-center justify-between px-1">
    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
      Your conversations
    </p>

    <span className="text-xs text-gray-400">
      {sessions.length}
    </span>
  </div>

  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
    {sessions.length === 0 ? (
      <p className="px-2 py-4 text-xs leading-6 text-gray-400">
        No conversations yet. Start a new conversation to begin learning.
      </p>
    ) : (
      sessions.map((session) => (
        <div
          key={session.id}
          className={`group flex items-center gap-1 rounded-lg transition ${
            session.id === sessionId
              ? "bg-[#EFEEFA]"
              : "hover:bg-gray-200/70"
          }`}
        >
          <button
            type="button"
            onClick={() => selectConversation(session.id)}
            disabled={loading || loadingHistory || deleting}
            className="flex min-w-0 flex-1 items-center gap-2 px-2 py-3 text-left disabled:opacity-50"
          >
            <MessageSquare
              size={16}
              className="shrink-0 text-[#655CE8]"
            />

            <span
              className={`truncate text-xs ${
                session.id === sessionId
                  ? "font-semibold text-[#302B85]"
                  : "font-medium text-gray-600"
              }`}
              title={session.title}
            >
              {session.title}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeleteTargetId(session.id);
              setShowDeleteConfirm(true);
            }}
            disabled={loading || deleting}
            title="Delete this conversation"
            aria-label={`Delete ${session.title}`}
            className="mr-1 rounded-md p-2 text-gray-400 opacity-100 transition hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))
    )}
  </div>
</div>


        <div className="flex-1" />

        {/* Sidebar footer */}
        <div className="border-t border-gray-200 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EAE8FF] text-[#302B85]">
              <User size={17} />
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800">
                Your learning space
              </p>
              <p className="text-xs text-gray-500">
                Learn smarter. Achieve more.
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <main className="flex min-w-0 flex-1 flex-col bg-white">

        {/* Top bar */}
        <header className="flex h-[72px] shrink-0 items-center justify-between gap-3 border-b border-gray-100 bg-white px-4 md:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-gray-600 transition hover:bg-gray-100"
              aria-label="Open sidebar"
            >
              <Menu size={21} />
            </button>

            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-gray-900 md:text-base">
                BRINLO AI Tutor
              </h1>

              <p className="max-w-[220px] truncate text-xs text-gray-500 md:max-w-md">
                {documentTitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 rounded-full bg-green-50 px-3 py-2 text-xs font-medium text-green-700 sm:flex">
              <span className="h-2 w-2 rounded-full bg-green-500" />
              Ready to help
            </div>

            <button
              type="button"
             onClick={() => {
  setDeleteTargetId(sessionId);
  setShowDeleteConfirm(true);
}}
              disabled={
                loading ||
                deleting ||
                (messages.length === 0 && !sessionId)
              }
              title="Delete conversation"
              aria-label="Delete conversation"
              className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-medium text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 size={16} />
              <span className="hidden sm:inline">Delete chat</span>
            </button>
          </div>
        </header>

        {/* Conversation area */}
        <section className="relative flex-1 overflow-y-auto bg-white">
          <div className="mx-auto min-h-full w-full max-w-[1000px] px-5 pb-10 pt-8 sm:px-8 md:px-12 md:pt-10">

            {/* Initial loading */}
            {loadingHistory && (
              <div className="flex min-h-[50vh] items-center justify-center">
                <div className="flex items-center gap-3 text-sm text-gray-500">
                  <LoaderCircle
                    size={20}
                    className="animate-spin text-[#302B85]"
                  />
                  Loading your conversation...
                </div>
              </div>
            )}

            {/* Empty state */}
            {!loadingHistory && messages.length === 0 && (
              <div className="flex min-h-[65vh] flex-col items-center justify-center py-12 text-center">
                <div className="mb-7 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F0EFFF] text-[#302B85]">
                  <Sparkles size={30} />
                </div>

                <h2 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">
                  What would you like to learn?
                </h2>

                <p className="mt-4 max-w-lg text-sm leading-7 text-gray-500 sm:text-base">
                  Ask BRINLO anything about your study material.
                  I'll help you understand difficult topics with
                  clear explanations, practical examples and
                  step-by-step guidance.
                </p>

                <div className="mt-9 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
                  {suggestions.map((item) => (
                  <button
  key={item.title}
  type="button"
  onClick={() => sendQuestion(item.prompt)}
  disabled={loading || deleting}
  className="group rounded-2xl border border-gray-200 bg-white p-5 text-left transition hover:border-[#302B85]/40 hover:bg-[#FAFAFF] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
>
                      <p className="text-sm font-semibold text-gray-800 transition group-hover:text-[#302B85]">
                        {item.title}
                      </p>

                      <p className="mt-2 text-xs leading-6 text-gray-500">
                        {item.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            {!loadingHistory && messages.length > 0 && (
              <div className="space-y-10">
                {messages.map((message, index) => {
                  const isAssistant = message.role === "assistant";
                  const isLatestAssistant =
                    index === latestAssistantIndex;

                  return (
                    <article
                      key={message.id}
                      className={`flex w-full ${
                        isAssistant
                          ? "justify-start"
                          : "justify-end"
                      }`}
                    >
                      {isAssistant ? (
                        <div className="w-full">
                          <div className="mb-4 flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white">
                              <Sparkles size={18} />
                            </div>

                            <span className="text-sm font-semibold text-gray-800">
                              BRINLO
                            </span>

                            <span className="text-xs text-gray-400">
                              AI Tutor
                            </span>
                          </div>

                          <div className="pl-0 sm:pl-12">
                            <div
                              className="max-w-none break-words text-[15px] leading-8 text-gray-700
                              [&_h1]:mb-4 [&_h1]:mt-7 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-gray-900
                              [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-gray-900
                              [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-gray-900
                              [&_p]:mb-5 [&_p]:leading-8
                              [&_strong]:font-semibold [&_strong]:text-gray-900
                              [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6
                              [&_ol]:mb-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6
                              [&_li]:pl-1
                              [&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-[#655CE8] [&_blockquote]:bg-[#F7F6FF] [&_blockquote]:px-5 [&_blockquote]:py-3 [&_blockquote]:text-gray-700
                              [&_hr]:my-8 [&_hr]:border-gray-200
                              [&_a]:font-medium [&_a]:text-[#302B85] [&_a]:underline
                              [&_table]:w-full [&_table]:border-collapse [&_table]:text-sm
                              [&_th]:border [&_th]:border-gray-200 [&_th]:bg-[#F4F3FC] [&_th]:p-3 [&_th]:text-left [&_th]:font-semibold [&_th]:text-gray-800
                              [&_td]:border [&_td]:border-gray-200 [&_td]:p-3 [&_td]:align-top
                              [&_tr:nth-child(even)]:bg-gray-50"
                            >
                              <div className="overflow-x-auto">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                  {message.content}
                                </ReactMarkdown>
                              </div>
                            </div>

                            {message.sources &&
                              message.sources.length > 0 && (
                                <div className="mt-6 border-t border-gray-100 pt-4">
                                  <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-gray-500">
                                    <FileText size={14} />
                                    PDF references
                                  </p>

                                  <div className="flex flex-wrap gap-2">
                                    {message.sources.map((source) => (
                                      <span
                                        key={source.chunkIndex}
                                        className="rounded-lg border border-[#E7E5F5] bg-[#F8F7FF] px-3 py-2 text-xs font-medium text-[#49418F]"
                                      >
                                        Pages{" "}
                                        {source.pageStart === source.pageEnd
                                          ? source.pageStart
                                          : `${source.pageStart}-${source.pageEnd}`}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                            {isLatestAssistant && !loading && (
                              <div className="mt-5 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendQuestion(
                                      "I still don't fully understand your last explanation. Explain the same topic in much simpler language, using an everyday example. Do not just repeat the same explanation."
                                    )
                                  }
                                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-[#302B85] hover:bg-[#F8F7FF] hover:text-[#302B85]"
                                >
                                  <RefreshCw size={13} />
                                  Simplify
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    sendQuestion(
                                      "Please explain the same topic in greater detail, step by step, with more useful information."
                                    )
                                  }
                                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-[#302B85] hover:bg-[#F8F7FF] hover:text-[#302B85]"
                                >
                                  <BookOpen size={13} />
                                  Explain further
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    sendQuestion(
                                      "Give me more practical, relatable examples of the topic we just discussed."
                                    )
                                  }
                                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 transition hover:border-[#302B85] hover:bg-[#F8F7FF] hover:text-[#302B85]"
                                >
                                  <Lightbulb size={13} />
                                  Give examples
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex max-w-[85%] items-start gap-3 sm:max-w-[75%]">
                          <div className="rounded-3xl bg-[#F1F0F8] px-5 py-3.5 text-[15px] leading-7 text-gray-800">
                            <p className="whitespace-pre-wrap">
                              {message.content}
                            </p>
                          </div>

                          <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">
                            <User size={16} />
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}

                {loading && (
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white">
                      <Bot size={18} />
                    </div>

                    <div className="flex items-center gap-3 py-2 text-sm text-gray-500">
                      <LoaderCircle
                        size={17}
                        className="animate-spin text-[#302B85]"
                      />
                      BRINLO is preparing your explanation...
                    </div>
                  </div>
                )}
              </div>
            )}

           {error && (
  <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
    <p className="text-sm font-medium text-amber-900">
      {error}
    </p>

    {showUpgradePrompt && (
      <div className="mt-3">
        <p className="text-sm leading-6 text-amber-800">
          Upgrade to BRINLO Pro to enjoy up to 100 AI Tutor
          questions every day.
        </p>

        <Link
          href="/pricing"
          className="mt-3 inline-flex items-center justify-center rounded-xl bg-[#302B85] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#25216B]"
        >
          Upgrade to Pro — ₦2,500/month
        </Link>

        <p className="mt-2 text-xs text-amber-700">
          Your existing PDFs and conversations will remain available.
        </p>
      </div>
    )}
  </div>
)}

            <div ref={bottomRef} />
          </div>
        </section>

        {/* Message composer */}
        <footer className="shrink-0 border-t border-gray-100 bg-white px-4 pb-4 pt-4 sm:px-7 sm:pb-5">
          <form
            onSubmit={handleSubmit}
            className="mx-auto w-full max-w-[900px]"
          >
            <div className="flex items-end gap-3 rounded-2xl border border-gray-300 bg-white px-3 py-2 shadow-sm transition focus-within:border-[#655CE8] focus-within:ring-2 focus-within:ring-[#655CE8]/10">
              <textarea
                ref={textareaRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Message BRINLO..."
                rows={1}
                maxLength={1000}
                disabled={loading || loadingHistory || deleting}
                className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-3 py-3 text-sm leading-6 text-gray-800 outline-none placeholder:text-gray-400 disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={
                  !question.trim() ||
                  loading ||
                  loadingHistory ||
                  deleting
                }
                aria-label="Send message"
                className="mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white transition hover:bg-[#25216B] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? (
                  <LoaderCircle size={18} className="animate-spin" />
                ) : (
                  <Send size={17} />
                )}
              </button>
            </div>

            <p className="mt-3 text-center text-[11px] text-gray-400">
              BRINLO AI can make mistakes. Verify important information against your study material.
            </p>
          </form>
        </footer>
      </main>

      {/* Delete confirmation */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 size={20} />
            </div>

            <h2
              id="delete-dialog-title"
              className="text-lg font-semibold text-gray-900"
            >
              Delete this conversation?
            </h2>

           <p className="mt-2 text-sm leading-6 text-gray-500">
  This will permanently delete only this conversation.
  Your other conversations and uploaded PDF will remain safe.
</p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {

                    setShowDeleteConfirm(false);
  setDeleteTargetId(null);
                }}
                disabled={deleting}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={deleteConversation}
                disabled={deleting}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {deleting && (
                  <LoaderCircle size={15} className="animate-spin" />
                )}
                {deleting ? "Deleting..." : "Delete conversation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
