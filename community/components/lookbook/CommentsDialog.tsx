"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityPost } from "@/lib/types";
import { CommentThread } from "@/components/lookbook/CommentThread";

type CommentsResponse = { comments: CommunityComment[]; comment_count: number };

export function CommentsDialog({
  post,
  open,
  onClose,
  onCount,
}: {
  post: CommunityPost;
  open: boolean;
  onClose: () => void;
  onCount: (commentCount: number) => void;
}) {
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [count, setCount] = useState(post.comment_count);
  const [error, setError] = useState<string | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const loading = open && loadedId !== post.id;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api<CommentsResponse>(`v1/community/posts/${post.id}/comments`)
      .then((data) => {
        if (cancelled) return;
        setComments(data.comments);
        setCount(data.comment_count);
        setError(null);
        setLoadedId(post.id);
        onCount(data.comment_count);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setError(err.message);
        setLoadedId(post.id);
      });
    return () => {
      cancelled = true;
    };
    // Count updates from this dialog should not reload the thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-100 flex items-end justify-center bg-black/55 sm:items-center sm:p-6">
      <button type="button" aria-label="Close comments" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="comments-dialog-title"
        className="relative flex max-h-dvh w-full flex-col overflow-hidden rounded-t-2xl border border-border-default bg-bg-surface shadow-xl sm:max-h-[min(88dvh,720px)] sm:w-[min(520px,calc(100vw-48px))] sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border-default px-4 py-3">
          <h2 id="comments-dialog-title" className="text-base font-semibold">
            Comments <span className="font-normal text-text-secondary">{count}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="grid size-9 place-items-center rounded-full text-text-secondary hover:bg-bg-subtle hover:text-text-primary"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {loading && <p className="py-8 text-center text-sm text-text-secondary">Opening comments…</p>}
          {!loading && error && <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">{error}</p>}
          {!loading && !error && (
            <CommentThread
              postId={post.id}
              postAuthorId={post.author.id}
              comments={comments}
              commentCount={count}
              onChange={(next) => {
                setComments(next.comments);
                setCount(next.comment_count);
                onCount(next.comment_count);
              }}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
