
"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MessageSquare, Send } from "lucide-react";

type StudyRoomMessage = {
  id: string;
  room_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

type StudyRoomChatProps = {
  roomId: string;
  currentUserId: string;
};

function mergeMessages(
  existing: StudyRoomMessage[],
  incoming: StudyRoomMessage[]
) {
  const messageMap = new Map<string, StudyRoomMessage>();

  [...existing, ...incoming].forEach((message) => {
    messageMap.set(message.id, message);
  });

  return Array.from(messageMap.values()).sort(
    (a, b) =>
      new Date(a.created_at).getTime() -
      new Date(b.created_at).getTime()
  );
}

export default function StudyRoomChat({
  roomId,
  currentUserId,
}: StudyRoomChatProps) {
  const [messages, setMessages] = useState<StudyRoomMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const channel = supabase
      .channel(`study-room-chat-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "group_study_room_messages",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (!active) return;

          const newMessage =
            payload.new as StudyRoomMessage;

          setMessages((current) =>
            mergeMessages(current, [newMessage])
          );
        }
      )
      .subscribe();

    async function loadMessages() {
      const { data, error } = await supabase
        .from("group_study_room_messages")
        .select("id, room_id, sender_id, body, created_at")
        .eq("room_id", roomId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!active) return;

      if (error) {
        setError("Could not load room messages. Please refresh.");
        setLoading(false);
        return;
      }

      const recentMessages = (data ?? []).reverse() as StudyRoomMessage[];

      setMessages((current) =>
        mergeMessages(current, recentMessages)
      );

      setLoading(false);
    }

    void loadMessages();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [roomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  async function sendMessage() {
    const trimmedMessage = messageText.trim();

    if (!trimmedMessage || sending) return;

    const supabase = createClient();

    setSending(true);
    setError("");

    const { data, error } = await supabase
      .from("group_study_room_messages")
      .insert({
        room_id: roomId,
        sender_id: currentUserId,
        body: trimmedMessage,
      })
      .select("id, room_id, sender_id, body, created_at")
      .single();

    if (error) {
      setError("Your message could not be sent. Please try again.");
      setSending(false);
      return;
    }

    if (data) {
      setMessages((current) =>
        mergeMessages(current, [data as StudyRoomMessage])
      );
    }

    setMessageText("");
    setSending(false);
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#302B85]/10 text-[#302B85]">
          <MessageSquare size={21} />
        </div>

        <div>
          <h2 className="font-bold text-gray-900">
            Group discussion
          </h2>
          <p className="text-xs text-gray-500">
            Chat live with everyone in this room
          </p>
        </div>
      </div>

      <div className="mt-6 flex h-[360px] flex-col overflow-y-auto rounded-xl border border-gray-100 bg-gray-50 p-4">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-gray-500">
              Loading messages...
            </p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <MessageSquare size={32} className="text-gray-300" />
            <h3 className="mt-3 font-semibold text-gray-800">
              Start the conversation
            </h3>
            <p className="mt-2 max-w-xs text-sm text-gray-500">
              Send the first message and start discussing with
              your study group.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((message) => {
              const isOwnMessage =
                message.sender_id === currentUserId;

              return (
                <div
                  key={message.id}
                  className={`flex ${
                    isOwnMessage ? "justify-end" : "justify-start"
                  }`}
                >
                  <div className="max-w-[85%]">
                    <p
                      className={`mb-1 text-[11px] font-medium ${
                        isOwnMessage
                          ? "text-right text-gray-500"
                          : "text-left text-gray-500"
                      }`}
                    >
                      {isOwnMessage ? "You" : "Room member"}
                    </p>

                    <div
                      className={`rounded-2xl px-4 py-3 ${
                        isOwnMessage
                          ? "rounded-br-sm bg-[#302B85] text-white"
                          : "rounded-bl-sm border border-gray-200 bg-white text-gray-800"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words text-sm leading-6">
                        {message.body}
                      </p>

                      <p
                        className={`mt-1 text-[10px] ${
                          isOwnMessage
                            ? "text-white/70"
                            : "text-gray-400"
                        }`}
                      >
                        {new Date(
                          message.created_at
                        ).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {error && (
        <p className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void sendMessage();
        }}
        className="mt-4 flex items-end gap-3"
      >
        <textarea
          value={messageText}
          onChange={(event) => setMessageText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void sendMessage();
            }
          }}
          maxLength={2000}
          rows={2}
          placeholder="Write a message..."
          aria-label="Write a chat message"
          className="min-w-0 flex-1 resize-none rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#302B85] focus:ring-2 focus:ring-[#302B85]/10"
        />

        <button
          type="submit"
          disabled={!messageText.trim() || sending}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#302B85] text-white transition hover:bg-[#25216b] disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send message"
        >
          <Send size={17} />
        </button>
      </form>

      <p className="mt-2 text-[11px] text-gray-400">
        Press Enter to send. Use Shift + Enter for a new line.
      </p>
    </div>
  );
}
