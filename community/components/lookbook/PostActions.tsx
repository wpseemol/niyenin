"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityPost } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { CommentsDialog } from "@/components/lookbook/CommentsDialog";

export type LikeChange = Pick<CommunityPost, "liked" | "like_count">;
export type PostChange = Partial<Pick<CommunityPost, "liked" | "like_count" | "comment_count">>;

export const postAction =
  "group inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium tabular-nums text-text-secondary transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary";

const count = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** Heart with the count. Changes at once and goes back if the server says no. */
export function LikeButton({ post, onChange }: { post: CommunityPost; onChange: (change: LikeChange) => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!user) {
      router.push("/login");
      return;
    }
    if (busy) return;
    const before = { liked: post.liked, like_count: post.like_count };
    setBusy(true);
    onChange({ liked: !before.liked, like_count: Math.max(0, before.like_count + (before.liked ? -1 : 1)) });
    try {
      const data = await api<LikeChange>(`v1/community/posts/${post.id}/react`, { method: "POST" });
      onChange({ liked: data.liked, like_count: data.like_count });
    } catch {
      onChange(before);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-pressed={post.liked}
      aria-label={`Like, ${post.like_count}`}
      className={cn(
        postAction,
        "cursor-pointer hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400",
        post.liked && "text-rose-600 dark:text-rose-400",
      )}
    >
      <Heart
        aria-hidden
        strokeWidth={1.75}
        className={cn(
          "size-5 transition-transform group-active:scale-125 motion-reduce:transition-none",
          post.liked && "fill-current",
        )}
      />
      {count.format(post.like_count)}
    </button>
  );
}

/** Speech bubble with the count. Opens comments in a popup on the feed. */
export function CommentButton({
  post,
  onChange,
}: {
  post: CommunityPost;
  onChange: (change: PostChange) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Comments, ${post.comment_count}`}
        className={cn(postAction, "cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary")}
      >
        <MessageCircle aria-hidden strokeWidth={1.75} className="size-5" />
        {count.format(post.comment_count)}
      </button>
      <CommentsDialog
        post={post}
        open={open}
        onClose={() => setOpen(false)}
        onCount={(comment_count) => onChange({ comment_count })}
      />
    </>
  );
}
