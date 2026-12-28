"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityAuthor } from "@/lib/types";
import { cn, displayName } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { btnOutline, btnPrimary } from "@/lib/ui";

export type FollowChange = { following: boolean; follower_count: number };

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
