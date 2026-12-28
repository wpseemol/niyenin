"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, Check, Plus } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityAuthor } from "@/lib/types";
import { cn, displayName } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { btnOutline, btnPrimary } from "@/lib/ui";

export type FollowChange = { following: boolean; notify: boolean; follower_count: number };

/** Follow or unfollow a page. Shows nothing on the user's own page. */
export function FollowButton({
  author,
  following,
  onChange,
  className,
}: {
  author: CommunityAuthor;
  following: boolean;
  onChange: (change: FollowChange) => void;
  className?: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (user?.id === author.id) return null;

  async function toggle() {
    if (!user) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      onChange(await api<FollowChange>(`v1/community/people/${author.id}/follow`, { method: following ? "DELETE" : "PUT" }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const Icon = following ? Check : Plus;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void toggle()}
      aria-pressed={following}
      aria-label={`${following ? "Following" : "Follow"} ${displayName(author)}`}
      className={cn(following ? btnOutline : btnPrimary, "shrink-0 cursor-pointer rounded-full px-4 py-2", className)}
    >
      <Icon aria-hidden className="size-4" />
      <span aria-live="polite">{failed ? "Try again" : following ? "Following" : "Follow"}</span>
    </button>
  );
}

/** The bell of a followed page: tell me about its new posts and lives, or stay quiet. */
export function PageBell({
  author,
  notify,
  onChange,
}: {
  author: CommunityAuthor;
  notify: boolean;
  onChange: (notify: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    onChange(!notify);
    try {
      await api(`v1/community/people/${author.id}/follow`, { method: "PATCH", body: JSON.stringify({ notify: !notify }) });
    } catch {
      onChange(notify);
    } finally {
      setBusy(false);
    }
  }

  const Icon = notify ? Bell : BellOff;
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void toggle()}
      aria-pressed={notify}
      aria-label={`Notifications from ${displayName(author)}`}
      title={notify ? "Notifications are on" : "Notifications are off"}
      className={cn(btnOutline, "size-10 shrink-0 cursor-pointer rounded-full p-0", notify && "border-brand-primary text-brand-primary")}
    >
      <Icon aria-hidden className={cn("size-4.5", notify && "fill-current")} />
    </button>
  );
}
