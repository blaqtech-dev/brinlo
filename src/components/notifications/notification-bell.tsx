
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Loader2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notification = {
  id: string;
  title: string;
  message: string;
  type: string;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
};

function formatNotificationDate(value: string) {
  return new Date(value).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function NotificationBell() {
  const supabase = useMemo(() => createClient(), []);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    const { data, error } = await supabase
      .from("user_notifications")
      .select(
        "id, title, message, type, action_url, read_at, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(10);

    if (!error && data) {
      const items = data as Notification[];

      setNotifications(items);
      setUnreadCount(items.filter((item) => !item.read_at).length);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadNotifications();

    const interval = window.setInterval(() => {
      void loadNotifications();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  const markAsRead = async (notificationId: string) => {
    const now = new Date().toISOString();

    const { error } = await supabase
      .from("user_notifications")
      .update({ read_at: now })
      .eq("id", notificationId)
      .is("read_at", null);

    if (!error) {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId
            ? { ...item, read_at: now }
            : item
        )
      );

      setUnreadCount((current) => Math.max(0, current - 1));
    }
  };

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;

    setMarkingAll(true);

    const now = new Date().toISOString();

    const { error } = await supabase
      .from("user_notifications")
      .update({ read_at: now })
      .is("read_at", null);

    if (!error) {
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          read_at: item.read_at || now,
        }))
      );

      setUnreadCount(0);
    }

    setMarkingAll(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 transition hover:bg-gray-50 hover:text-[#302B85]"
      >
        <Bell size={19} />

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 cursor-default"
          />

          <div className="fixed right-3 top-[76px] z-40 w-[calc(100vw-24px)] max-w-[360px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl sm:absolute sm:right-0 sm:top-12 sm:w-[360px]">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-4">
              <div>
                <h2 className="text-sm font-bold text-gray-900">
                  Notifications
                </h2>
                <p className="mt-0.5 text-xs text-gray-400">
                  {unreadCount} unread
                </p>
              </div>

              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    disabled={markingAll}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#302B85] hover:underline disabled:opacity-50"
                  >
                    {markingAll ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <CheckCheck size={14} />
                    )}
                    Mark all read
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="max-h-[min(380px,calc(100dvh-180px))] overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-400">
                  <Loader2 size={16} className="animate-spin" />
                  Loading notifications...
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-gray-50 text-gray-400">
                    <Bell size={19} />
                  </div>
                  <p className="text-sm font-semibold text-gray-800">
                    You're all caught up
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    New learning updates will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {notifications.map((item) => {
                    const content = (
                      <div
                        className={`flex gap-3 px-4 py-4 transition hover:bg-gray-50 ${
                          !item.read_at ? "bg-indigo-50/40" : ""
                        }`}
                      >
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                            !item.read_at
                              ? "bg-[#302B85]"
                              : "bg-transparent"
                          }`}
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-gray-900">
                            {item.title}
                          </p>

                          <p className="mt-1 text-xs leading-5 text-gray-500">
                            {item.message}
                          </p>

                          <p className="mt-2 text-[10px] text-gray-400">
                            {formatNotificationDate(item.created_at)}
                          </p>
                        </div>
                      </div>
                    );

                    return item.action_url ? (
                      <Link
                        key={item.id}
                        href={item.action_url}
                        onClick={() => {
                          if (!item.read_at) {
                            void markAsRead(item.id);
                          }
                          setOpen(false);
                        }}
                        className="block"
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (!item.read_at) {
                            void markAsRead(item.id);
                          }
                        }}
                        className="block w-full text-left"
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-gray-100 px-4 py-3">
              <p className="text-center text-[10px] text-gray-400">
                BRINLO learning updates
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
