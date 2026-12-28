"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, Heart, MessageCircle, Radio, SquarePen, UserPlus, X, type LucideIcon } from "lucide-react";
import { Popover } from "radix-ui";
import type { CommunityNotification } from "@/lib/types";
import { cn, displayName, timeAgo } from "@/lib/utils";
import { useNotifications } from "@/components/providers/NotificationProvider";
import { AuthorAvatar } from "@/components/ui/author";

const KIND: Record<CommunityNotification["type"], { icon: LucideIcon; color: string; text: string }> = {
  post: { icon: SquarePen, color: "bg-brand-primary", text: "shared a new post" },
  live: { icon: Radio, color: "bg-red-600", text: "is live" },
  follow: { icon: UserPlus, color: "bg-sky-600", text: "started following you" },
  like: { icon: Heart, color: "bg-rose-600", text: "liked your post" },
  comment: { icon: MessageCircle, color: "bg-brand-primary", text: "commented on your post" },
};

function target(item: CommunityNotification) {
  if (item.live) return `/live/${item.live.id}`;
  if (item.post) return `/posts/${item.post.slug}${item.type === "comment" ? "#comments" : ""}`;
  return `/people/${item.actor.page}`;
}

function NotificationRow({ item, onOpen }: { item: CommunityNotification; onOpen: () => void }) {
  const { icon: Icon, color, text } = KIND[item.type];
  const detail = item.live?.title ?? item.post?.text;
  return (
    <Link
      href={target(item)}
      onClick={onOpen}
      className="flex min-w-0 flex-1 items-start gap-3 rounded-lg p-2.5 transition-colors hover:bg-bg-subtle focus-visible:outline-2 focus-visible:outline-brand-primary"
    >
      <span className="relative shrink-0">
        <AuthorAvatar author={item.actor} />
        <span className={cn("absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full border-2 border-bg-surface text-white", color)}>
          <Icon aria-hidden className="size-2.5" strokeWidth={2.5} />
        </span>
      </span>
      <span className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-semibold">{displayName(item.actor)}</span>{" "}
        {item.live && !item.live.open ? "was live" : text}
        {detail && <span className="mt-0.5 block truncate text-text-secondary">{detail}</span>}
        <span className="mt-0.5 block text-xs text-text-secondary">{timeAgo(item.created_at)}</span>
      </span>
      {!item.read && (
        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-primary">
          <span className="sr-only">New</span>
        </span>
      )}
    </Link>
  );
}

/** Bell in the header with the list, and a short message when something arrives. */
export function NotificationBell() {
  const { items, unread, latest, dismissLatest, markRead } = useNotifications();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!latest) return;
    const timer = window.setTimeout(dismissLatest, 7000);
    return () => window.clearTimeout(timer);
  }, [latest, dismissLatest]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    dismissLatest();
    if (unread > 0) void markRead();
  }

  return (
    <>
      <Popover.Root open={open} onOpenChange={onOpenChange}>
        <Popover.Trigger
          aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
          className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-border-default text-text-primary transition-colors hover:border-brand-primary hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-brand-primary"
        >
          <Bell aria-hidden strokeWidth={1.75} className="size-5" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-bg-surface bg-red-600 px-1 text-[10px] font-bold tabular-nums text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={10}
            collisionPadding={12}
            className="z-50 flex max-h-[min(70vh,34rem)] w-[min(24rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-border-default bg-bg-surface text-text-primary shadow-xl outline-none"
          >
            <h2 className="border-b border-border-default px-4 py-3 font-semibold">Notifications</h2>
            {items.length === 0 ? (
              <p className="px-6 py-12 text-center text-sm leading-6 text-text-secondary">
                Nothing yet. Follow a page and its new posts and lives show up here.
              </p>
            ) : (
              <ul className="overflow-y-auto p-1.5">
                {items.map((item) => (
                  <li key={item.id} className="flex">
                    <NotificationRow item={item} onOpen={() => setOpen(false)} />
                  </li>
                ))}
              </ul>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <div role="status" className="fixed inset-x-3 bottom-20 z-50 sm:left-auto sm:right-6 sm:w-88 lg:bottom-6">
        {latest && !open && (
          <div className="flex items-start gap-1 rounded-xl border border-border-default bg-bg-surface p-1.5 text-text-primary shadow-xl">
            <NotificationRow item={latest} onOpen={dismissLatest} />
            <button
              type="button"
              onClick={dismissLatest}
              aria-label="Close"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
