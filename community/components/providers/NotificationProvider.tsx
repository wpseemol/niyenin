"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { CommunityNotification } from "@/lib/types";
import { useAuth } from "@/components/providers/AuthProvider";

type NotificationState = {
  items: CommunityNotification[];
  unread: number;
  /** The one that just arrived, shown as a short message on screen. */
  latest: CommunityNotification | null;
  dismissLatest: () => void;
  markRead: () => Promise<void>;
};

const NotificationContext = createContext<NotificationState>({
  items: [],
  unread: 0,
  latest: null,
  dismissLatest: () => {},
  markRead: async () => {},
});

type Inbox = { items: CommunityNotification[]; unread: number };
const EMPTY: Inbox = { items: [], unread: 0 };
/** Also check over HTTP, in case the live connection is blocked or dropped. */
const POLL_MS = 60_000;

function socketUrl(path: string, ticket: string) {
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001").replace(/^http/i, "ws").replace(/\/$/, "");
  return `${base}${path}?ticket=${encodeURIComponent(ticket)}`;
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Keyed by user, so nothing from the last account shows after signing in as someone else.
  const [inbox, setInbox] = useState<{ userId: string; data: Inbox } | null>(null);
  const [latest, setLatest] = useState<{ userId: string; item: CommunityNotification } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let attempts = 0;
    let retryTimer: number | undefined;
    let socket: WebSocket | null = null;

    const load = () =>
      api<{ notifications: CommunityNotification[]; unread_count: number }>("v1/community/notifications")
        .then((data) => {
          if (!stopped) setInbox({ userId, data: { items: data.notifications, unread: data.unread_count } });
        })
        .catch(() => undefined);

    const retry = () => {
      if (stopped) return;
      attempts += 1;
      retryTimer = window.setTimeout(() => void connect(), Math.min(60_000, 1000 * 2 ** Math.min(attempts, 6)));
    };

    const connect = async () => {
      try {
        const { ticket, path } = await api<{ ticket: string; path: string }>("v1/community/notifications/ticket", {
          method: "POST",
        });
        if (stopped) return;
        socket = new WebSocket(socketUrl(path, ticket));
        socket.onopen = () => {
          attempts = 0;
          // Anything that came in while disconnected.
          void load();
        };
        socket.onmessage = (message) => {
          try {
            const event = JSON.parse(String(message.data)) as { type: string; notification?: CommunityNotification };
            if (event.type !== "notification" || !event.notification) return;
            setLatest({ userId, item: event.notification });
            void load();
          } catch {
            // Not a message we know.
          }
        };
        socket.onclose = retry;
      } catch {
        retry();
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    void load();
    void connect();
    const poll = window.setInterval(onVisible, POLL_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.close();
    };
  }, [userId]);

  const dismissLatest = useCallback(() => setLatest(null), []);
  const markRead = useCallback(async () => {
    // The rows keep their "new" mark until the next load, so the reader can see which ones are new.
    setInbox((now) => now && { ...now, data: { ...now.data, unread: 0 } });
    await api("v1/community/notifications/read", { method: "POST" }).catch(() => undefined);
  }, []);

  const data = inbox && inbox.userId === userId ? inbox.data : EMPTY;
  const shown = latest && latest.userId === userId ? latest.item : null;
  const value = useMemo(
    () => ({ ...data, latest: shown, dismissLatest, markRead }),
    [data, shown, dismissLatest, markRead],
  );
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  return useContext(NotificationContext);
}
