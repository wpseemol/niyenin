"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
    ArrowLeft,
    Check,
    MessageCircle,
    Pencil,
    Share2,
    Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityPost } from "@/lib/types";
import { cn, displayName, formatTaka, timeAgo } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { FollowButton } from "@/components/lookbook/FollowButton";
import { LikeButton, postAction } from "@/components/lookbook/PostActions";
import { CommentThread } from "@/components/lookbook/CommentThread";
import { PostMedia } from "@/components/lookbook/PostMedia";
import { AuthorLink } from "@/components/ui/author";
import { STOREFRONT_URL } from "@/lib/site";
import { btnPrimary, card } from "@/lib/ui";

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
    const [unpublish, setUnpublish] = useState(false);
    const [busy, setBusy] = useState(false);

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

    async function onPublish(published: boolean) {
        setBusy(true);
        setNotice(null);
        try {
            const data = await api<{ post: CommunityPost }>(`v1/community/posts/${post.id}`, {
                method: "PATCH",
                body: JSON.stringify({ published }),
            });
            setData((now) => (now && now.post.id === post.id ? { ...now, post: { ...now.post, ...data.post } } : now));
        } catch (err) {
            setNotice(err instanceof Error ? err.message : "Could not update this post");
        } finally {
            setBusy(false);
            setUnpublish(false);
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

                        {(post.live || post.audience === "followers" || post.published === false) && (
                            <div className="mt-3 flex flex-wrap gap-1.5">
                                {post.live && (
                                    <span
                                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                            post.live.fresh ? "bg-red-600 text-white" : "bg-bg-subtle text-text-secondary"
                                        }`}
                                    >
                                        {post.live.fresh ? "Live" : "Replay"}
                                    </span>
                                )}
                                {post.audience === "followers" && (
                                    <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
                                        Followers
                                    </span>
                                )}
                                {post.published === false && (
                                    <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
                                        Unpublished
                                    </span>
                                )}
                            </div>
                        )}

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
                                        ? document
                                              .getElementById("comments")
                                              ?.querySelector("textarea")
                                              ?.focus()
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
                                <>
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
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                            post.published === false
                                                ? void onPublish(true)
                                                : setUnpublish(true)
                                        }
                                        className={cn(
                                            postAction,
                                            "cursor-pointer hover:bg-brand-primary/10 hover:text-brand-primary",
                                        )}
                                    >
                                        {post.published === false ? "Publish" : "Unpublish"}
                                    </button>
                                </>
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

                        <CommentThread
                            postId={post.id}
                            postAuthorId={post.author.id}
                            comments={comments}
                            commentCount={post.comment_count}
                            onChange={({ comments: next, comment_count }) =>
                                setData((now) =>
                                    now && now.post.id === post.id
                                        ? {
                                              ...now,
                                              comments: next,
                                              post: { ...now.post, comment_count },
                                          }
                                        : now,
                                )
                            }
                        />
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
            <ConfirmDialog
                open={unpublish}
                title="Unpublish this post?"
                description="Other people will not see it on the lookbook or your page. You can publish it again later."
                confirmLabel="Unpublish"
                busy={busy}
                onCancel={() => setUnpublish(false)}
                onConfirm={() => void onPublish(false)}
            />
        </div>
    );
}
