"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityPost } from "@/lib/types";
import { formatTaka, timeAgo } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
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

export default function PostPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { user } = useAuth();
    const [post, setPost] = useState<CommunityPost | null>(null);
    const [comments, setComments] = useState<CommunityComment[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const form = useForm<CommentValues>({
        resolver: zodResolver(commentSchema),
        defaultValues: { body: "" },
    });

    async function load() {
        const data = await api<{
            post: CommunityPost;
            comments: CommunityComment[];
        }>(`v1/community/posts/${id}`);
        setPost(data.post);
        setComments(data.comments);
        setError(null);
    }

    useEffect(() => {
        let cancelled = false;
        api<{ post: CommunityPost; comments: CommunityComment[] }>(
            `v1/community/posts/${id}`,
        )
            .then((data) => {
                if (cancelled) return;
                setPost(data.post);
                setComments(data.comments);
                setError(null);
            })
            .catch((err: Error) => {
                if (!cancelled) setError(err.message);
            });
        return () => {
            cancelled = true;
        };
    }, [id]);

    async function onComment(values: CommentValues) {
        if (!user) {
            router.push("/login");
            return;
        }
        await api(`v1/community/posts/${id}/comments`, {
            method: "POST",
            body: JSON.stringify(values),
        });
        form.reset();
        await load();
    }

    async function onDelete() {
        setBusy(true);
        try {
            await api(`v1/community/posts/${id}`, { method: "DELETE" });
            router.push("/");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not delete");
        } finally {
            setBusy(false);
            setConfirm(false);
        }
    }

    if (error && (!post || post.id !== id)) {
        return <p className="text-sm text-error">{error}</p>;
    }
    if (!post || post.id !== id) {
        return <p className="text-sm text-text-secondary">Opening this look…</p>;
    }

    return (
        <div className="grid gap-6 pb-20 lg:grid-cols-[minmax(0,1fr)_340px]">
            <article className={`${card} overflow-hidden`}>
                <div className="flex items-center gap-3 p-4 sm:px-6">
                    <AuthorAvatar author={post.author} />
                    <div className="min-w-0">
                        <AuthorName
                            author={post.author}
                            className="text-sm font-semibold"
                        />
                        <p className="text-xs text-text-secondary">
                            {post.author.shop ? "Store" : "Member"} ·{" "}
                            {timeAgo(post.created_at)}
                        </p>
                    </div>
                </div>
                {post.media.map((item) =>
                    item.kind === "video" ? (
                        <video
                            key={item.id}
                            src={item.url}
                            controls
                            className="w-full bg-black"
                        />
                    ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            key={item.id}
                            src={item.url}
                            alt={post.product?.name ?? ""}
                            width={item.width ?? undefined}
                            height={item.height ?? undefined}
                            className="h-auto w-full"
                        />
                    ),
                )}
                <div className="space-y-3 p-6">
                    {post.body && (
                        <p className="text-lg leading-relaxed">
                            {post.body}
                        </p>
                    )}
                    {post.product && (
                        <a
                            href={`${STOREFRONT_URL}/shop/${post.product.slug}`}
                            className="flex items-center gap-2 rounded border border-border-default bg-bg-subtle px-4 py-3 text-sm transition-colors hover:border-brand-primary"
                        >
                            <LookIcon name="pinned-product" />
                            <span>
                                {post.product.name} ·{" "}
                                {formatTaka(post.product.price)}
                            </span>
                            <span className="ml-auto shrink-0 font-semibold text-brand-primary">
                                See in shop
                            </span>
                        </a>
                    )}
                    {user?.id === post.author.id && (
                        <button
                            type="button"
                            onClick={() => setConfirm(true)}
                            className="text-sm font-medium text-error"
                        >
                            Delete this look
                        </button>
                    )}
                </div>
            </article>
            <aside className="space-y-4">
                <div className={`${card} p-5`}>
                    <h2 className="flex items-center gap-2 text-xl font-semibold">
                        <LookIcon name="comment" className="size-6" />
                        Notes
                    </h2>
                    <ul className="mt-4 space-y-3">
                        {comments.map((comment) => (
                            <li key={comment.id}>
                                <AuthorName
                                    author={comment.author}
                                    className="text-sm font-medium"
                                />
                                <p className="text-sm text-text-secondary">
                                    {comment.body}
                                </p>
                            </li>
                        ))}
                        {comments.length === 0 && (
                            <li className="text-sm text-text-secondary">
                                No notes yet.
                            </li>
                        )}
                    </ul>
                </div>
                <Form {...form}>
                    <form
                        onSubmit={form.handleSubmit(onComment)}
                        className={`${card} p-5`}
                    >
                        <FormField
                            control={form.control}
                            name="body"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Leave a note</FormLabel>
                                    <FormControl>
                                        <textarea
                                            {...field}
                                            rows={3}
                                            className={inputClass}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <button className={`${btnPrimary} mt-3`}>
                            Send
                        </button>
                    </form>
                </Form>
            </aside>
            <ConfirmDialog
                open={confirm}
                title="Delete this look?"
                description="The post, photos, film, and notes leave the lookbook. This cannot be undone."
                confirmLabel="Delete look"
                busy={busy}
                onCancel={() => setConfirm(false)}
                onConfirm={() => void onDelete()}
            />
        </div>
    );
}
