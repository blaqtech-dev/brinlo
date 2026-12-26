
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
 
  useState,
  type FormEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Send,
  Sparkles,
   Trash2,
  MessageSquare,
  FileText,
  Loader2,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  BookOpen,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Conversation = {
  id: string;
  title: string;
  updated_at: string;
};

type PageReference = {
  fileName: string;
  pageNumber: number;
};

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  page_references?: PageReference[];
  created_at?: string;
};

export default function NotesAIPage() {
  const params = useParams<{ collectionId: string }>();
  const collectionId = params.collectionId;
  const router = useRouter();

  const supabase = useMemo(() => createClient(), []);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [collectionTitle, setCollectionTitle] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] =
    useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
const [upgradeInfo, setUpgradeInfo] = useState<{
  used: number;
  limit: number;
  upgradeUrl: string;
} | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [deletingConversation, setDeletingConversation] =
  useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    const { data, error: conversationError } = await supabase
      .from("note_chat_conversations")
      .select("id, title, updated_at")
      .eq("collection_id", collectionId)
      .order("updated_at", { ascending: false });

    if (conversationError) {
      throw conversationError;
    }

    setConversations(data ?? []);
  }, [collectionId, supabase]);

  const loadMessages = useCallback(
    async (conversationId: string) => {
      const { data, error: messageError } = await supabase
        .from("note_chat_messages")
        .select("id, role, content, page_references, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (messageError) {
        throw messageError;
      }

      setMessages(
        (data ?? []).map((item) => ({
          ...item,
          role: item.role as "user" | "assistant",
          page_references: Array.isArray(item.page_references)
            ? (item.page_references as PageReference[])
            : [],
        }))
      );
    },
    [supabase]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setLoading(true);
      setError("");

      try {
        const { data: collection, error: collectionError } =
          await supabase
            .from("note_collections")
            .select("id, title")
            .eq("id", collectionId)
            .single();

        if (collectionError || !collection) {
          throw new Error("Unable to find this notes collection.");
        }

        if (cancelled) return;

        setCollectionTitle(collection.title);
        await loadConversations();
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load AI Notes."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPage();

    return () => {
      cancelled = true;
    };
  }, [collectionId, loadConversations, supabase]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, sending]);

  useEffect(() => {
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  async function handleSelectConversation(id: string) {
    setError("");
    setActiveConversation(id);
    setMessages([]);
    setQuestion("");
    setSidebarOpen(false);

    try {
      await loadMessages(id);
    } catch {
      setError("Unable to load this conversation.");
    }
  }

  function handleNewConversation() {
    setActiveConversation(null);
    setMessages([]);
    setQuestion("");
    setError("");
    setSidebarOpen(false);
  }

  async function handleDeleteConversation(id: string) {
  const confirmed = window.confirm(
    "Are you sure you want to delete this conversation? This cannot be undone."
  );

  if (!confirmed) return;

  setDeletingConversation(id);
  setError("");

  try {
    const { error: deleteError } = await supabase
      .from("note_chat_conversations")
      .delete()
      .eq("id", id)
      .eq("collection_id", collectionId);

    if (deleteError) throw deleteError;

    if (activeConversation === id) {
      setActiveConversation(null);
      setMessages([]);
    }

    await loadConversations();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Unable to delete this conversation."
    );
  } finally {
    setDeletingConversation(null);
  }
}

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || sending) return;

    setSending(true);
    setError("");
    setUpgradeInfo(null);
    setQuestion("");

    try {
      const response = await fetch(
        `/api/note-collections/${collectionId}/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: trimmedQuestion,
            conversationId: activeConversation,
          }),
        }
      );

      const data = await response.json();

   if (!response.ok) {
  if (data.code === "AI_DAILY_LIMIT_REACHED") {
    setUpgradeInfo({
      used: data.used ?? 5,
      limit: data.limit ?? 5,
      upgradeUrl: data.upgradeUrl ?? "/pricing",
    });

    throw new Error(
      data.error || "You've reached your daily AI Notes question limit."
    );
  }

  throw new Error(
    data.error || "Unable to send your question."
  );
}

      setActiveConversation(data.conversationId);

      const now = new Date().toISOString();

      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "user",
          content: trimmedQuestion,
          created_at: now,
        },
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer,
          page_references: data.pageReferences ?? [],
          created_at: now,
        },
      ]);

      await loadConversations();
    } catch (err) {
      setQuestion(trimmedQuestion);
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="animate-spin text-indigo-600" size={30} />
      </div>
    );
  }

  return (
  <main className="relative flex h-dvh max-h-dvh min-h-0 w-full overflow-hidden bg-white dark:bg-gray-950">

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close conversation sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}

      {/* Conversation sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(85vw,320px)] flex-col border-r border-gray-200 bg-gray-50 transition-transform duration-200 dark:border-gray-800 dark:bg-gray-900 md:sticky md:top-0 md:z-30 md:h-dvh md:shrink-0 md:transition-[width] ${
          sidebarOpen
            ? "translate-x-0 md:w-72"
            : "-translate-x-full md:w-0 md:overflow-hidden md:border-r-0"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 px-4 dark:border-gray-800">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Sparkles size={19} />
            </div>

            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                BRINLO
              </p>
              <p className="truncate text-xs text-gray-500">
                {collectionTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-200 dark:hover:bg-gray-800"
            aria-label="Close sidebar"
          >
            <X size={18} className="md:hidden" />
            <PanelLeftClose size={18} className="hidden md:block" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={handleNewConversation}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <Plus size={17} />
            New conversation
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Recent conversations
          </p>

          {conversations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 p-4 text-center dark:border-gray-700">
              <MessageSquare
                size={22}
                className="mx-auto mb-2 text-gray-400"
              />
              <p className="text-xs leading-5 text-gray-500">
                Your conversations will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
  {conversations.map((conversation) => (
    <div
      key={conversation.id}
      className={`group flex items-center gap-1 rounded-xl transition ${
        activeConversation === conversation.id
          ? "bg-indigo-100 dark:bg-indigo-950/50"
          : "hover:bg-gray-200/70 dark:hover:bg-gray-800"
      }`}
    >
      <button
        type="button"
        onClick={() =>
          handleSelectConversation(conversation.id)
        }
        className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl px-3 py-3 text-left text-sm ${
          activeConversation === conversation.id
            ? "text-indigo-700 dark:text-indigo-300"
            : "text-gray-600 dark:text-gray-300"
        }`}
      >
        <MessageSquare
          size={16}
          className="mt-0.5 shrink-0"
        />

        <span className="line-clamp-2 min-w-0">
          {conversation.title}
        </span>
      </button>

      <button
        type="button"
        onClick={() =>
          handleDeleteConversation(conversation.id)
        }
        disabled={deletingConversation === conversation.id}
        title="Delete conversation"
        aria-label={`Delete ${conversation.title}`}
        className="mr-2 flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-400 opacity-100 transition hover:bg-red-100 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 dark:hover:bg-red-950/40"
      >
        {deletingConversation === conversation.id ? (
          <Loader2 size={15} className="animate-spin" />
        ) : (
          <Trash2 size={15} />
        )}
      </button>
    </div>
  ))}
</div>
          )}
        </div>

        <div className="shrink-0 border-t border-gray-200 p-3 dark:border-gray-800">
          <button
            type="button"
            onClick={() => router.push(`/notes/${collectionId}`)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-gray-600 transition hover:bg-gray-200/70 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <ArrowLeft size={17} />
            Back to notes collection
          </button>
        </div>
      </aside>

      {/* Main chat workspace */}
      <section className="flex min-w-0 flex-1 flex-col bg-white dark:bg-gray-950">

        {/* Compact chat header */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-3 sm:px-6 dark:border-gray-800 dark:bg-gray-950">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-indigo-600 dark:hover:bg-gray-800"
              aria-label={
                sidebarOpen ? "Close sidebar" : "Open sidebar"
              }
            >
              {sidebarOpen ? (
                <PanelLeftClose size={20} />
              ) : (
                <Menu size={21} />
              )}
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                Notes AI
              </h1>
              <p className="truncate text-xs text-gray-500">
                {collectionTitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:border-indigo-300 hover:text-indigo-600 sm:text-sm dark:border-gray-700 dark:text-gray-300"
          >
            <Plus size={16} />
            <span className="hidden sm:inline">New chat</span>
          </button>
        </header>

        {/* Error message */}
       {error && (
  <div className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 sm:mx-6 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
    <p>{error}</p>

    {upgradeInfo && (
      <div className="mt-3">
        <p className="text-xs text-red-600 dark:text-red-400">
          Daily usage: {upgradeInfo.used}/{upgradeInfo.limit} questions.
        </p>

        <Link
          href={upgradeInfo.upgradeUrl}
          className="mt-3 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          Upgrade to BRINLO Pro – ₦2,500/month
        </Link>

        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          Get up to 100 AI Notes questions daily. Your existing notes and conversations remain available.
        </p>
      </div>
    )}
  </div>
)}

        {/* Messages */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-4 sm:px-8 sm:py-5">

            {messages.length === 0 ? (
              <div className="my-auto flex flex-col items-center justify-center py-12 text-center">
                <div className="mb-6 flex size-16 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40">
                  <BookOpen
                    className="text-indigo-600"
                    size={30}
                  />
                </div>

                <h2 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">
                  What would you like to learn?
                </h2>

                <p className="mt-3 max-w-md text-sm leading-7 text-gray-500 dark:text-gray-400">
                  Ask questions about your {collectionTitle} notes.
                  I can explain difficult topics, give examples,
                  compare concepts and help you prepare for exams.
                </p>

                <div className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
                  {[
                    {
                      title: "Explain my notes",
                      description: "Break down difficult topics simply.",
                      prompt: "Explain my notes in simple terms.",
                    },
                  
                    {
                      title: "Give me examples",
                      description: "Use examples to explain concepts.",
                      prompt: "Give me practical examples from my notes.",
                    },
                    {
                      title: "Prepare for exams",
                      description: "Help me revise important topics.",
                      prompt: "Help me prepare for an exam using my notes.",
                    },
                  ].map((suggestion) => (
                    <button
                      key={suggestion.title}
                      type="button"
                      onClick={() => setQuestion(suggestion.prompt)}
                      className="rounded-2xl border border-gray-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-gray-800 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/20"
                    >
                      <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                        {suggestion.title}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-gray-500">
                        {suggestion.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex w-full ${
                    message.role === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  {message.role === "assistant" && (
                    <div className="mr-3 mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                      <Sparkles size={17} />
                    </div>
                  )}

                  <div
                    className={`min-w-0 ${
                      message.role === "user"
                        ? "max-w-[90%] rounded-2xl bg-indigo-600 px-4 py-3 text-white sm:max-w-[75%]"
                        : "w-full max-w-4xl py-1 text-gray-800 dark:text-gray-200"
                    }`}
                  >
                    {message.role === "user" ? (
                      <div className="whitespace-pre-wrap text-sm leading-7">
                        {message.content}
                      </div>
                    ) : (
                      <div className="break-words text-sm leading-7 [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mb-3 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:font-semibold [&_li]:my-1 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_strong]:font-semibold [&_strong]:text-gray-900 dark:[&_strong]:text-white [&_table]:my-5 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-gray-200 [&_td]:p-3 [&_td]:text-sm dark:[&_td]:border-gray-700 [&_th]:border [&_th]:border-gray-200 [&_th]:bg-gray-50 [&_th]:p-3 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold dark:[&_th]:border-gray-700 dark:[&_th]:bg-gray-900 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-400 [&_blockquote]:pl-4 [&_blockquote]:text-gray-600 dark:[&_blockquote]:text-gray-400 [&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-indigo-700 dark:[&_code]:bg-gray-800 dark:[&_code]:text-indigo-300">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {message.content.replace(
                            /\\?<br\s*\/?>/gi,
                            "\n"
                          )}
                        </ReactMarkdown>
                      </div>
                    )}

                    {message.role === "assistant" &&
                      message.page_references &&
                      message.page_references.length > 0 && (
                        <div className="mt-5 border-t border-gray-200 pt-3 dark:border-gray-800">
                          <p className="mb-2 text-xs font-semibold text-gray-500">
                            Sources
                          </p>

                          <div className="flex flex-wrap gap-2">
                            {message.page_references.map(
                              (reference, index) => (
                                <span
                                  key={`${reference.fileName}-${reference.pageNumber}-${index}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                                >
                                  <FileText size={13} />
                                  {reference.fileName} · Page{" "}
                                  {reference.pageNumber}
                                </span>
                              )
                            )}
                          </div>
                        </div>
                      )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <div className="flex size-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60">
                  <Sparkles size={16} />
                </div>
                <span className="flex items-center gap-2">
                  BRINLO is thinking
                  <Loader2 size={15} className="animate-spin" />
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Fixed composer */}
      <div className="sticky bottom-0 z-20 shrink-0 border-t border-gray-200 bg-white px-3 py-2 sm:px-6 dark:border-gray-800 dark:bg-gray-950">
          <form
            onSubmit={handleSend}
            className="mx-auto w-full max-w-5xl"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-gray-200 bg-gray-50 p-2 transition focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 dark:border-gray-700 dark:bg-gray-900 dark:focus-within:ring-indigo-950">
              <textarea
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
                rows={1}
                maxLength={4000}
                placeholder="Message BRINLO..."
                className="max-h-36 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 text-sm text-gray-800 outline-none placeholder:text-gray-400 dark:text-white"
              />

              <button
                type="submit"
                disabled={!question.trim() || sending}
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Send message"
              >
                {sending ? (
                  <Loader2 size={19} className="animate-spin" />
                ) : (
                  <Send size={19} />
                )}
              </button>
            </div>

            <p className="mt-1 text-center text-[11px] text-gray-400">
              BRINLO AI can make mistakes. Verify important information against your original notes.
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
