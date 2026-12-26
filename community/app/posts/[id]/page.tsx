"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityPost } from "@/lib/types";
import { displayName, formatTaka, timeAgo } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
        return <p className="text-sm text-live">{error}</p>;
    }
    if (!post || post.id !== id) {
        return <p className="text-sm text-ink/50">Opening this look…</p>;
    }

    return (
        <div className="grid gap-6 pb-20 lg:grid-cols-[minmax(0,1fr)_340px]">
            <article className="overflow-hidden rounded-4xl bg-white ring-1 ring-ink/5">
                {post.media.map((item) =>
                    item.kind === "video" ? (
                        <video
                            key={item.id}
                            src={item.url}
                            controls
                            className="w-full bg-ink"
                        />
                    ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                            key={item.id}
                            src={item.url}
                            alt=""
                            className="w-full"
                        />
                    ),
                )}
                <div className="space-y-3 p-6">
                    <p className="text-sm text-ink/50">
                        {displayName(post.author)} · {timeAgo(post.created_at)}
                    </p>
                    {post.body && (
                        <p className="font-serif text-3xl leading-snug">
                            {post.body}
                        </p>
                    )}
                    {post.product && (
                        <div className="rounded-2xl bg-paper px-4 py-3 text-sm">
                            Pinned · {post.product.name} ·{" "}
                            {formatTaka(post.product.price)}
                        </div>
                    )}
                    {user?.id === post.author.id && (
                        <button
                            type="button"
                            onClick={() => setConfirm(true)}
                            className="text-sm text-live"
                        >
                            Delete this look
                        </button>
                    )}
                </div>
            </article>
            <aside className="space-y-4">
                <div className="rounded-[28px] bg-white p-5 ring-1 ring-ink/5">
                    <h2 className="font-serif text-2xl">Notes</h2>
                    <ul className="mt-4 space-y-3">
                        {comments.map((comment) => (
                            <li key={comment.id}>
                                <p className="text-sm font-medium">
                                    {displayName(comment.author)}
                                </p>
                                <p className="text-sm text-ink/70">
                                    {comment.body}
                                </p>
                            </li>
                        ))}
                        {comments.length === 0 && (
                            <li className="text-sm text-ink/45">
                                No notes yet.
                            </li>
                        )}
                    </ul>
                </div>
                <Form {...form}>
                    <form
                        onSubmit={form.handleSubmit(onComment)}
                        className="rounded-[28px] bg-white p-5 ring-1 ring-ink/5"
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
                                            className="w-full rounded-2xl border border-ink/10 px-3 py-2 outline-none"
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <button className="mt-3 rounded-full bg-ink px-4 py-2 text-sm text-paper">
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
