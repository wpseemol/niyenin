"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    ArrowLeft,
    Check,
    MessageCircle,
    Pencil,
    Send,
    Share2,
    Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityPost } from "@/lib/types";
import { cn, displayName, formatTaka, timeAgo } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FollowButton } from "@/components/lookbook/FollowButton";
import { LikeButton, postAction } from "@/components/lookbook/PostActions";
import { PostMedia } from "@/components/lookbook/PostMedia";
import { AuthorAvatar, AuthorLink, AuthorName } from "@/components/ui/author";
import { STOREFRONT_URL } from "@/lib/site";
import { btnPrimary, card, inputClass } from "@/lib/ui";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";

type PostResponse = {
    post: CommunityPost;
    author_following: boolean;
    author_live: { id: string; title: string } | null;
    comments: CommunityComment[];
};

function when(iso: string) {
    const ago = timeAgo(iso);
    return ago === "just now" ? ago : `${ago} ago`;
}

export default function PostPage() {
    /** A slug, or the number from an older link. */
    const { slug: key } = useParams<{ slug: string }>();
    const router = useRouter();
    const { user } = useAuth();
    const [data, setData] = useState<PostResponse | null>(null);
    const [error, setError] = useState<{ key: string; message: string } | null>(
        null,
    );
    const [notice, setNotice] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const form = useForm<CommentValues>({
        resolver: zodResolver(commentSchema),
        defaultValues: { body: "" },
    });

    useEffect(() => {
        let cancelled = false;
        api<PostResponse>(`v1/community/posts/${encodeURIComponent(key)}`)
            .then((response) => {
                if (cancelled) return;
                setData(response);
                setError(null);
                if (response.post.slug !== key) {
                    router.replace(
                        `/posts/${response.post.slug}${window.location.hash}`,
                        { scroll: false },
                    );
                }
            })
            .catch((err: Error) => {
                if (!cancelled) setError({ key, message: err.message });
            });
        return () => {
            cancelled = true;
        };
    }, [key, router]);

    const current =
        data && (data.post.slug === key || data.post.id === key) ? data : null;

    // The comments are not on the page yet when the browser first looks for `#comments`.
    const shownId = current?.post.id;
    useEffect(() => {
        if (shownId && window.location.hash === "#comments") {
            document
                .getElementById("comments")
                ?.scrollIntoView({ block: "start" });
        }
    }, [shownId]);

    if (!current) {
        if (error?.key !== key)
            return (
                <p className="text-sm text-text-secondary">
                    Opening this look…
                </p>
            );
        return (
            <div className={`${card} mx-auto max-w-lg px-6 py-14 text-center`}>
                <h1 className="text-xl font-semibold">
                    We could not open this post
                </h1>
                <p className="mt-2 text-sm text-text-secondary">
                    {error.message}
                </p>
                <Link href="/" className={`${btnPrimary} mt-5`}>
                    Back to the lookbook
                </Link>
            </div>
        );
    }

    const { post, comments, author_live: live } = current;
    const canDelete =
        user &&
        (user.id === post.author.id ||
            ["super_admin", "admin", "moderator"].includes(user.role));

    async function onComment(values: CommentValues) {
        if (!user) {
            router.push("/login");
            return;
        }
        setNotice(null);
        try {
            await api(`v1/community/posts/${post.id}/comments`, {
                method: "POST",
                body: JSON.stringify(values),
            });
            form.reset();
            setData(await api<PostResponse>(`v1/community/posts/${post.id}`));
        } catch (err) {
            setNotice(
                err instanceof Error
                    ? err.message
                    : "Could not send your comment",
            );
        }
    }

    async function onShare() {
        const url = `${window.location.origin}/posts/${post.slug}`;
        setNotice(null);
        try {
            if (
                navigator.share &&
                window.matchMedia("(pointer: coarse)").matches
            ) {
                await navigator.share({
                    url,
                    title: post.product?.name ?? "Niyenin Lookbook",
                });
                return;
            }
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            if (err instanceof Error && err.name === "AbortError") return;
            setNotice("Could not copy the link. Copy it from the address bar.");
        }
    }

    async function onDelete() {
        setBusy(true);
        try {
            await api(`v1/community/posts/${post.id}`, { method: "DELETE" });
            router.push("/");
        } catch (err) {
            setNotice(err instanceof Error ? err.message : "Could not delete");
        } finally {
            setBusy(false);
            setConfirm(false);
        }
    }

    return (
        <div className="pb-20 lg:pb-0">
            <h1 className="sr-only">Post by {displayName(post.author)}</h1>
            <Link
                href="/"
                className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary transition-colors hover:text-brand-primary"
            >
                <ArrowLeft aria-hidden className="size-4" />
                Lookbook
            </Link>

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
                <div className={`${card} overflow-hidden`}>
                    {post.media.length > 0 ? (
                        <PostMedia key={post.id} post={post} />
                    ) : (
                        <div className="grid min-h-72 place-items-center bg-brand-tint px-6 py-14 sm:px-12 lg:min-h-110">
                            <p className="max-w-2xl whitespace-pre-line wrap-break-word text-center text-2xl font-semibold leading-snug sm:text-3xl">
                                {post.body || "A quiet note"}
                            </p>
                        </div>
                    )}
                </div>

                <div className="space-y-4">
                    <article className={`${card} p-5`}>
                        <header className="flex items-center gap-3">
                            <AuthorLink
                                author={post.author}
                                note={
                                    <>
                                        {post.author.verified ? "Verified" : "Not verified"}{" "}
                                        ·{" "}
                                        <time dateTime={post.created_at}>
                                            {when(post.created_at)}
                                        </time>
                                    </>
                                }
                            />
                            {live && (
                                <Link
                                    href={`/live/${live.id}`}
                                    aria-label={`Live now: ${live.title}`}
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                                >
                                    <span
                                        aria-hidden
                                        className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none"
                                    />
                                    Live now
                                </Link>
                            )}
                            {!live && (
                                <FollowButton
                                    author={post.author}
                                    following={current.author_following}
                                    onChange={({ following }) =>
                                        setData(
                                            (now) =>
                                                now && {
                                                    ...now,
                                                    author_following: following,
                                                },
                                        )
                                    }
                                />
                            )}
                        </header>

                        {post.media.length > 0 && post.body && (
                            <p className="mt-4 whitespace-pre-line wrap-break-word text-[15px] leading-relaxed">
                                {post.body}
                            </p>
                        )}

                        {post.product && (
                            <a
                                href={`${STOREFRONT_URL}/shop/${post.product.slug}`}
                                className="group mt-4 flex items-center gap-3 rounded-xl border border-border-default bg-bg-subtle p-3 transition-colors hover:border-brand-primary"
                            >
                                {post.product.thumbnail && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={post.product.thumbnail}
                                        alt=""
                                        className="size-16 shrink-0 rounded-lg border border-border-default bg-white object-contain p-1"
                                    />
                                )}
                                <span className="min-w-0 flex-1">
                                    <span className="line-clamp-2 text-sm font-medium leading-snug">
                                        {post.product.name}
                                    </span>
                                    <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm">
                                        <span className="font-semibold">
                                            {formatTaka(post.product.price)}
                                        </span>
                                        {post.product.compare_at_price &&
                                            Number(
                                                post.product.compare_at_price,
                                            ) > Number(post.product.price) && (
                                                <s className="text-xs text-text-secondary">
                                                    {formatTaka(
                                                        post.product
                                                            .compare_at_price,
                                                    )}
                                                </s>
                                            )}
                                        <span className="ml-auto font-semibold text-brand-hover group-hover:underline dark:text-brand-deep">
                                            See in shop
                                        </span>
                                    </span>
                                </span>
                            </a>
                        )}

                        <div className="mt-4 flex items-center gap-1 border-t border-border-default pt-3">
                            <LikeButton
                                post={post}
                                onChange={(change) =>
                                    setData((now) =>
                                        now && now.post.id === post.id
                                            ? {
                                                  ...now,
                                                  post: {
                                                      ...now.post,
                                                      ...change,
                                                  },
                                              }
                                            : now,
                                    )
                                }
                            />
                            <button
                                type="button"
                                onClick={() =>
                                    user
                                        ? form.setFocus("body")
                                        : router.push("/login")
                                }
                                aria-label={`Write a comment, ${post.comment_count} so far`}
                                className={cn(
                                    postAction,
                                    "cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary",
                                )}
                            >
                                <MessageCircle
                                    aria-hidden
                                    strokeWidth={1.75}
                                    className="size-5"
                                />
                                {post.comment_count}
                            </button>
                            <button
                                type="button"
                                onClick={() => void onShare()}
                                className={cn(
                                    postAction,
                                    "cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary",
                                )}
                            >
                                {copied ? (
                                    <Check
                                        aria-hidden
                                        strokeWidth={1.75}
                                        className="size-5"
                                    />
                                ) : (
                                    <Share2
                                        aria-hidden
                                        strokeWidth={1.75}
                                        className="size-5"
                                    />
                                )}
                                <span aria-live="polite">
                                    {copied ? "Link copied" : "Share"}
                                </span>
                            </button>
                            {user?.id === post.author.id && (
                                <Link
                                    href={`/posts/${post.slug}/edit`}
                                    aria-label="Edit this post"
                                    title="Edit this post"
                                    className={cn(
                                        postAction,
                                        "ml-auto cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary",
                                    )}
                                >
                                    <Pencil
                                        aria-hidden
                                        strokeWidth={1.75}
                                        className="size-5"
                                    />
                                    Edit
                                </Link>
                            )}
                            {canDelete && (
                                <button
                                    type="button"
                                    onClick={() => setConfirm(true)}
                                    aria-label="Delete this post"
                                    title="Delete this post"
                                    className={cn(
                                        postAction,
                                        user?.id === post.author.id
                                            ? "cursor-pointer hover:bg-error/10 hover:text-error"
                                            : "ml-auto cursor-pointer hover:bg-error/10 hover:text-error",
                                    )}
                                >
                                    <Trash2
                                        aria-hidden
                                        strokeWidth={1.75}
                                        className="size-5"
                                    />
                                </button>
                            )}
                        </div>
                        {notice && (
                            <p role="alert" className="mt-2 text-sm text-error">
                                {notice}
                            </p>
                        )}
                    </article>

                    <section
                        id="comments"
                        aria-labelledby="comments-title"
                        className={`${card} scroll-mt-6 p-5`}
                    >
                        <h2
                            id="comments-title"
                            className="text-base font-semibold"
                        >
                            Comments{" "}
                            <span className="font-normal text-text-secondary">
                                {post.comment_count}
                            </span>
                        </h2>

                        {comments.length === 0 ? (
                            <p className="py-6 text-center text-sm text-text-secondary">
                                No comments yet. Write the first one.
                            </p>
                        ) : (
                            <ul className="mt-4 max-h-96 space-y-4 overflow-y-auto">
                                {comments.map((comment) => (
                                    <li
                                        key={comment.id}
                                        className="flex gap-2.5"
                                    >
                                        <Link
                                            href={`/people/${comment.author.page}`}
                                            className="h-fit"
                                            aria-label={`Open the page of ${displayName(comment.author)}`}
                                        >
                                            <AuthorAvatar
                                                author={comment.author}
                                                className="size-8 text-xs"
                                            />
                                        </Link>
                                        <div className="min-w-0 flex-1">
                                            <div className="w-fit max-w-full rounded-2xl rounded-tl-sm bg-bg-subtle px-3.5 py-2">
                                                <AuthorName
                                                    author={comment.author}
                                                    className="text-[13px] font-semibold"
                                                />
                                                <p className="whitespace-pre-line wrap-break-word text-sm leading-relaxed">
                                                    {comment.body}
                                                </p>
                                            </div>
                                            <time
                                                dateTime={comment.created_at}
                                                className="ml-3.5 mt-1 block text-xs text-text-secondary"
                                            >
                                                {when(comment.created_at)}
                                            </time>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}

                        <div className="mt-4 border-t border-border-default pt-4">
                            {user ? (
                                <Form {...form}>
                                    <form
                                        onSubmit={form.handleSubmit(onComment)}
                                    >
                                        <FormField
                                            control={form.control}
                                            name="body"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel className="sr-only">
                                                        Your comment
                                                    </FormLabel>
                                                    <FormControl>
                                                        <textarea
                                                            {...field}
                                                            rows={2}
                                                            placeholder="Write a comment"
                                                            className={`${inputClass} resize-none rounded-xl`}
                                                        />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <div className="mt-2 flex justify-end">
                                            <button
                                                disabled={
                                                    form.formState.isSubmitting
                                                }
                                                className={btnPrimary}
                                            >
                                                <Send
                                                    aria-hidden
                                                    className="size-4"
                                                />
                                                {form.formState.isSubmitting
                                                    ? "Sending…"
                                                    : "Send"}
                                            </button>
                                        </div>
                                    </form>
                                </Form>
                            ) : (
                                <p className="text-sm text-text-secondary">
                                    <Link
                                        href="/login"
                                        className="font-semibold text-brand-primary hover:underline"
                                    >
                                        Log in
                                    </Link>{" "}
                                    to like or comment.
                                </p>
                            )}
                        </div>
                    </section>
                </div>
            </div>

            <ConfirmDialog
                open={confirm}
                title="Delete this post?"
                description="The post, its photos, video and comments leave the lookbook. This cannot be undone."
                confirmLabel="Delete post"
                busy={busy}
                onCancel={() => setConfirm(false)}
                onConfirm={() => void onDelete()}
            />
        </div>
    );
}
