"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityComment } from "@/lib/types";
import { displayName, timeAgo } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { btnPrimary, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

type Mode =
  | { kind: "new" }
  | { kind: "reply"; comment: CommunityComment; rootId: string }
  | { kind: "edit"; comment: CommunityComment };

function when(iso: string) {
  const ago = timeAgo(iso);
  return ago === "just now" ? ago : `${ago} ago`;
}

function edited(comment: CommunityComment) {
  if (!comment.updated_at) return false;
  return new Date(comment.updated_at).getTime() - new Date(comment.created_at).getTime() > 1500;
}

function replaceComment(list: CommunityComment[], next: CommunityComment): CommunityComment[] {
  return list.map((item) => {
    if (item.id === next.id) return { ...next, replies: item.replies ?? next.replies ?? [] };
    return { ...item, replies: replaceComment(item.replies ?? [], next) };
  });
}

function removeComment(list: CommunityComment[], id: string): CommunityComment[] {
  return list
    .filter((item) => item.id !== id)
    .map((item) => ({ ...item, replies: removeComment(item.replies ?? [], id) }));
}

function addComment(list: CommunityComment[], next: CommunityComment): CommunityComment[] {
  if (!next.parent_id) return [...list, { ...next, replies: next.replies ?? [] }];
  return list.map((item) =>
    item.id === next.parent_id ? { ...item, replies: [...(item.replies ?? []), { ...next, replies: [] }] } : item,
  );
}

export function CommentThread({
  postId,
  postAuthorId,
  comments,
  commentCount,
  onChange,
}: {
  postId: string;
  postAuthorId: string;
  comments: CommunityComment[];
  commentCount: number;
  onChange: (next: { comments: CommunityComment[]; comment_count: number }) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>({ kind: "new" });
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommunityComment | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<CommentValues>({
    resolver: zodResolver(commentSchema),
    defaultValues: { body: "" },
  });
  const staff = Boolean(user && ["super_admin", "admin", "moderator"].includes(user.role));

  useEffect(() => {
    if (mode.kind === "new") return;
    form.setFocus("body");
    // Reply and edit should land in the composer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode.kind, postId]);

  function start(next: Mode) {
    setMode(next);
    setNotice(null);
    form.reset({ body: next.kind === "edit" ? next.comment.body : "" });
  }

  async function onSubmit(values: CommentValues) {
    if (!user) {
      router.push("/login");
      return;
    }
    setNotice(null);
    try {
      if (mode.kind === "edit") {
        const data = await api<{ comment: CommunityComment }>(
          `v1/community/posts/${postId}/comments/${mode.comment.id}`,
          { method: "PATCH", body: JSON.stringify(values) },
        );
        onChange({ comments: replaceComment(comments, data.comment), comment_count: commentCount });
      } else {
        const data = await api<{ comment: CommunityComment; comment_count: number }>(
          `v1/community/posts/${postId}/comments`,
          {
            method: "POST",
            body: JSON.stringify({
              body: values.body,
              parent_id: mode.kind === "reply" ? mode.rootId : undefined,
            }),
          },
        );
        onChange({ comments: addComment(comments, data.comment), comment_count: data.comment_count });
      }
      start({ kind: "new" });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not save your comment");
    }
  }

  async function onDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      const data = await api<{ comment_count: number }>(
        `v1/community/posts/${postId}/comments/${pendingDelete.id}`,
        { method: "DELETE" },
      );
      onChange({ comments: removeComment(comments, pendingDelete.id), comment_count: data.comment_count });
      if (mode.kind !== "new" && mode.comment.id === pendingDelete.id) start({ kind: "new" });
      setPendingDelete(null);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  function canDelete(comment: CommunityComment) {
    return Boolean(user && (user.id === comment.author.id || user.id === postAuthorId || staff));
  }

  function CommentItem({ comment, rootId, reply }: { comment: CommunityComment; rootId: string; reply?: boolean }) {
    return (
      <li className={reply ? "ml-8 flex gap-2.5" : "flex gap-2.5"}>
        <Link
          href={`/people/${comment.author.page}`}
          className="h-fit"
          aria-label={`Open the page of ${displayName(comment.author)}`}
        >
          <AuthorAvatar author={comment.author} className="size-8 text-xs" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="w-fit max-w-full rounded-2xl rounded-tl-sm bg-bg-subtle px-3.5 py-2">
            <AuthorName author={comment.author} className="text-[13px] font-semibold" />
            <p className="whitespace-pre-line wrap-break-word text-sm leading-relaxed">{comment.body}</p>
          </div>
          <div className="ml-3.5 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
            <time dateTime={comment.created_at}>{when(comment.created_at)}</time>
            {edited(comment) && <span>Edited</span>}
            <button
              type="button"
              onClick={() =>
                user ? start({ kind: "reply", comment, rootId }) : router.push("/login")
              }
              className="font-semibold text-text-primary hover:text-brand-primary"
            >
              Reply
            </button>
            {user?.id === comment.author.id && (
              <button
                type="button"
                onClick={() => start({ kind: "edit", comment })}
                className="font-semibold text-text-primary hover:text-brand-primary"
              >
                Edit
              </button>
            )}
            {canDelete(comment) && (
              <button
                type="button"
                onClick={() => setPendingDelete(comment)}
                className="font-semibold text-text-primary hover:text-error"
              >
                Delete
              </button>
            )}
          </div>
          {(comment.replies?.length ?? 0) > 0 && (
            <ul className="mt-3 space-y-3">
              {comment.replies!.map((item) => (
                <CommentItem key={item.id} comment={item} rootId={rootId} reply />
              ))}
            </ul>
          )}
        </div>
      </li>
    );
  }

  const placeholder =
    mode.kind === "edit"
      ? "Edit your comment"
      : mode.kind === "reply"
        ? `Reply to ${displayName(mode.comment.author)}`
        : "Write a comment";

  return (
    <div>
      {comments.length === 0 ? (
        <p className="py-6 text-center text-sm text-text-secondary">No comments yet. Write the first one.</p>
      ) : (
        <ul className="mt-4 max-h-96 space-y-4 overflow-y-auto pr-1">
          {comments.map((comment) => (
            <CommentItem key={comment.id} comment={comment} rootId={comment.id} />
          ))}
        </ul>
      )}

      <div className="mt-4 border-t border-border-default pt-4">
        {mode.kind !== "new" && (
          <p className="mb-2 flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>
              {mode.kind === "edit" ? "Editing your comment" : `Replying to ${displayName(mode.comment.author)}`}
            </span>
            <button type="button" onClick={() => start({ kind: "new" })} className="font-semibold hover:text-brand-primary">
              Cancel
            </button>
          </p>
        )}
        {user ? (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <FormField
                control={form.control}
                name="body"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="sr-only">{placeholder}</FormLabel>
                    <FormControl>
                      <textarea
                        {...field}
                        rows={2}
                        placeholder={placeholder}
                        className={`${inputClass} resize-none rounded-xl`}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="mt-2 flex justify-end">
                <button disabled={form.formState.isSubmitting} className={btnPrimary}>
                  <Send aria-hidden className="size-4" />
                  {form.formState.isSubmitting
                    ? "Saving…"
                    : mode.kind === "edit"
                      ? "Save"
                      : mode.kind === "reply"
                        ? "Reply"
                        : "Send"}
                </button>
              </div>
            </form>
          </Form>
        ) : (
          <p className="text-sm text-text-secondary">
            <Link href="/login" className="font-semibold text-brand-primary hover:underline">
              Log in
            </Link>{" "}
            to like or comment.
          </p>
        )}
        {notice && (
          <p role="alert" className="mt-2 text-sm text-error">
            {notice}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this comment?"
        description={
          pendingDelete && (pendingDelete.replies?.length ?? 0) > 0
            ? "The comment and its replies leave the post. This cannot be undone."
            : "This comment leaves the post. This cannot be undone."
        }
        confirmLabel="Delete comment"
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
