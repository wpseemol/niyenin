"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import type { CommunityComment, CommunityLive } from "@/lib/types";
import { displayName, formatTaka } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LookIcon } from "@/components/ui/look-icon";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormMessage,
} from "@/components/ui/form";

export default function LiveRoomPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { user } = useAuth();
    const videoRef = useRef<HTMLVideoElement>(null);
    const [live, setLive] = useState<CommunityLive | null>(null);
    const [messages, setMessages] = useState<CommunityComment[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const form = useForm<CommentValues>({
        resolver: zodResolver(commentSchema),
        defaultValues: { body: "" },
    });

    const isHost = Boolean(user && live && user.id === live.host.id);

    useEffect(() => {
        api<{ live: CommunityLive }>(`v1/community/lives/${id}`)
            .then((data) => setLive(data.live))
            .catch((err: Error) => setError(err.message));
    }, [id]);

    useEffect(() => {
        let after = 0;
        let timer: number;
        async function poll() {
            const data = await api<{ messages: CommunityComment[] }>(
                `v1/community/lives/${id}/chat?after=${after}`,
            );
            if (data.messages.length) {
                after = Number(
                    data.messages[data.messages.length - 1]?.id ?? after,
                );
                setMessages((current) => [...current, ...data.messages]);
            }
            timer = window.setTimeout(() => void poll(), 2500);
        }
        void poll();
        return () => window.clearTimeout(timer);
    }, [id]);

    useEffect(() => {
        if (!isHost || !videoRef.current) return;
        let stream: MediaStream | null = null;
        navigator.mediaDevices
            ?.getUserMedia({ video: true, audio: true })
            .then((media) => {
                stream = media;
                if (videoRef.current) videoRef.current.srcObject = media;
            })
            .catch(() => {
                /* Host can still run the stage without a camera. */
            });
        return () => {
            stream?.getTracks().forEach((track) => track.stop());
        };
    }, [isHost]);

    async function send(values: CommentValues) {
        if (!user) {
            router.push("/login");
            return;
        }
        await api(`v1/community/lives/${id}/chat`, {
            method: "POST",
            body: JSON.stringify(values),
        });
        form.reset();
    }

    async function endLive() {
        await api(`v1/community/lives/${id}/end`, { method: "POST" });
        router.push("/live");
    }

    async function feature(productId: string) {
        const data = await api<{ live: CommunityLive }>(
            `v1/community/lives/${id}/feature`,
            {
                method: "PATCH",
                body: JSON.stringify({ product_id: productId }),
            },
        );
        setLive(data.live);
    }

    if (error) return <p className="p-6 text-sm text-error">{error}</p>;
    if (!live)
        return <p className="p-6 text-sm text-text-secondary">Opening the stage…</p>;

    const playback = live.playback_url;
    const isFile = playback
        ? /\.(mp4|webm)(\?|$)/i.test(playback) || playback.includes("/uploads/")
        : false;

    return (
        // Always dark, whatever the site theme. `--brand-deep` turns pale in dark mode, so the colour is fixed here.
        <div className="dark min-h-screen bg-[#002603] text-white">
            <div className="container mx-auto grid min-h-screen gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
                <aside className="space-y-3">
                    <Link href="/live" className="text-sm text-white/70 hover:text-white">
                        ← Stages
                    </Link>
                    <p className="text-2xl font-semibold">{live.title}</p>
                    <p className="text-sm text-white/70">
                        {displayName(live.host)}
                    </p>
                    <div className="space-y-2">
                        {live.products.map((product) => (
                            <button
                                key={product.id}
                                type="button"
                                onClick={() =>
                                    isHost && void feature(product.id)
                                }
                                className={`w-full rounded border p-3 text-left text-sm ${
                                    live.featured_product?.id === product.id
                                        ? "border-brand-primary bg-brand-primary text-white"
                                        : "border-white/15 bg-white/8"
                                }`}
                            >
                                <span className="block">{product.name}</span>
                                <span className="text-xs opacity-70">
                                    {formatTaka(product.price)}
                                </span>
                            </button>
                        ))}
                    </div>
                </aside>

                <section className="relative overflow-hidden rounded-xl border border-white/15 bg-black">
                    <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
                        <span className="rounded bg-brand-primary px-2 py-1 text-xs font-semibold">
                            {live.status === "live" ? "LIVE" : "ENDED"}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-xs">
                            <LookIcon name="popular" className="size-4" />
                            {live.viewer_count} watching
                        </span>
                    </div>
                    {isHost ? (
                        <video
                            ref={videoRef}
                            autoPlay
                            muted
                            playsInline
                            className="h-full min-h-[70vh] w-full object-cover"
                        />
                    ) : isFile && playback ? (
                        <video
                            src={playback}
                            controls
                            autoPlay
                            className="h-full min-h-[70vh] w-full object-cover"
                        />
                    ) : playback ? (
                        <iframe
                            title="Live playback"
                            src={playback}
                            className="h-full min-h-[70vh] w-full"
                            allow="autoplay; encrypted-media"
                        />
                    ) : (
                        <div className="grid min-h-[70vh] place-items-center px-8 text-center">
                            <div>
                                <p className="text-4xl font-semibold">
                                    {live.title}
                                </p>
                                <p className="mt-3 text-sm text-white/70">
                                    The host is on stage. Add a playback link
                                    when you start if viewers should see the
                                    stream here.
                                </p>
                            </div>
                        </div>
                    )}
                    {live.featured_product && (
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between rounded-xl border border-white/15 bg-black/65 p-3 backdrop-blur">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">
                                    Featured
                                </p>
                                <p className="flex items-center gap-2">
                                    <LookIcon name="pinned-product" />
                                    {live.featured_product.name}
                                </p>
                            </div>
                            <p>{formatTaka(live.featured_product.price)}</p>
                        </div>
                    )}
                </section>

                <aside className="flex min-h-[70vh] flex-col rounded-xl border border-white/15 bg-white/6 p-4">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white/60">
                        <LookIcon name="comment" />
                        Margin notes
                    </p>
                    <div className="mt-3 flex-1 space-y-3 overflow-y-auto">
                        {messages.map((message) => (
                            <p key={message.id} className="text-sm">
                                <span className="text-white/60">
                                    {displayName(message.author)} ·{" "}
                                </span>
                                {message.body}
                            </p>
                        ))}
                    </div>
                    {live.status === "live" && (
                        <Form {...form}>
                            <form
                                onSubmit={form.handleSubmit(send)}
                                className="mt-3"
                            >
                                <FormField
                                    control={form.control}
                                    name="body"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormControl>
                                                <input
                                                    {...field}
                                                    placeholder="Say something…"
                                                    className="w-full rounded border border-white/20 bg-white/10 px-4 py-2 text-sm outline-none focus:border-brand-primary"
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </form>
                        </Form>
                    )}
                    {isHost && live.status === "live" && (
                        <button
                            type="button"
                            onClick={() => setConfirm(true)}
                            className="mt-3 text-sm font-medium text-error"
                        >
                            End stage
                        </button>
                    )}
                </aside>
            </div>
            <ConfirmDialog
                open={confirm}
                title="End this stage?"
                description="Viewers will see the live as ended. Chat stays readable, and this cannot be undone."
                confirmLabel="End stage"
                onCancel={() => setConfirm(false)}
                onConfirm={() => void endLive()}
            />
        </div>
    );
}
