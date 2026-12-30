"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, uploadApi } from "@/lib/api";
import type { CommunityComment, CommunityLive } from "@/lib/types";
import { displayName, formatTaka, timeAgo } from "@/lib/utils";
import { commentSchema, type CommentValues } from "@/lib/validators/community";
import { LIVE_RECORDING_MAX_BYTES, pickRecorderMime, recordingFileName } from "@/lib/liveRecording";
import { HostCamera } from "@/components/live/HostCamera";
import { UploadProgress } from "@/components/upload/UploadProgress";
import { VideoPlayer } from "@/components/lookbook/VideoPlayer";
import { useAuth } from "@/components/providers/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { STOREFRONT_URL } from "@/lib/site";
import { btnPrimary } from "@/lib/ui";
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
    const chatEnd = useRef<HTMLDivElement>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const pendingRecording = useRef<Blob | null>(null);
    const [live, setLive] = useState<CommunityLive | null>(null);
    const [messages, setMessages] = useState<CommunityComment[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [confirm, setConfirm] = useState(false);
    const [ending, setEnding] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveProgress, setSaveProgress] = useState(0);
    const [recording, setRecording] = useState(false);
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
        let cancelled = false;
        async function poll() {
            try {
                const data = await api<{ messages: CommunityComment[] }>(
                    `v1/community/lives/${id}/chat?after=${after}`,
                );
                if (cancelled) return;
                if (data.messages.length) {
                    after = Number(data.messages[data.messages.length - 1]?.id ?? after);
                    setMessages((current) => [...current, ...data.messages]);
                }
            } catch {
                /* Keep the last notes on screen if a poll fails. */
            }
            if (!cancelled) timer = window.setTimeout(() => void poll(), 2500);
        }
        void poll();
        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [id]);

    useEffect(() => {
        chatEnd.current?.scrollIntoView({ block: "end" });
    }, [messages.length]);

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

    function startRecording(stream: MediaStream | null) {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
            recorderRef.current.stop();
        }
        recorderRef.current = null;
        chunksRef.current = [];
        setRecording(false);
        if (!stream || typeof MediaRecorder === "undefined") return;
        const mime = pickRecorderMime();
        try {
            const recorder = mime
                ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_200_000 })
                : new MediaRecorder(stream, { videoBitsPerSecond: 1_200_000 });
            recorder.ondataavailable = (event) => {
                if (event.data.size) chunksRef.current.push(event.data);
            };
            recorder.start(1000);
            recorderRef.current = recorder;
            setRecording(true);
        } catch {
            setRecording(false);
        }
    }

    async function stopRecording() {
        const recorder = recorderRef.current;
        if (!recorder || recorder.state === "inactive") return null;
        const blob = await new Promise<Blob>((resolve) => {
            recorder.onstop = () => {
                resolve(new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" }));
            };
            recorder.stop();
        });
        recorderRef.current = null;
        setRecording(false);
        return blob.size > 32 ? blob : null;
    }

    async function endLive() {
        setEnding(true);
        setError(null);
        try {
            const blob = pendingRecording.current ?? (await stopRecording());
            if (blob) {
                pendingRecording.current = blob;
                if (blob.size > LIVE_RECORDING_MAX_BYTES) {
                    throw new Error("The recording is over 40 MB. End a shorter stage, or add a playback link.");
                }
                setSaving(true);
                const body = new FormData();
                body.append("video", blob, recordingFileName(blob.type));
                const saved = await uploadApi<{ live: CommunityLive }>(
                    `v1/community/lives/${id}/recording`,
                    body,
                    setSaveProgress,
                );
                setLive(saved.live);
                pendingRecording.current = null;
            }
            await api(`v1/community/lives/${id}/end`, { method: "POST" });
            router.push("/live");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not end the stage");
            setEnding(false);
            setSaving(false);
            setConfirm(false);
        }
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

    if (error && !live)
        return (
            <div className="grid min-h-dvh place-items-center bg-[#002603] px-6">
                <div className="max-w-lg text-center">
                    <h1 className="text-xl font-semibold text-white">
                        We could not open this stage
                    </h1>
                    <p className="mt-2 text-sm text-white/70">{error}</p>
                    <Link href="/live" className={`${btnPrimary} mt-5`}>
                        Back to stages
                    </Link>
                </div>
            </div>
        );
    if (!live)
        return <p className="grid min-h-dvh place-items-center bg-[#002603] text-sm text-white/70">Opening the stage…</p>;

    const playback = live.playback_url;
    const isFile = playback
        ? /\.(mp4|webm)(\?|$)/i.test(playback) || playback.includes("/uploads/")
        : false;
    const ended = live.status === "ended";

    return (
        // Always dark, whatever the site theme. `--brand-deep` turns pale in dark mode, so the colour is fixed here.
        <div className="dark min-h-dvh bg-[#07140a] text-white">
            <header className="border-b border-white/10 bg-black/30">
                <div className="container mx-auto flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
                    <Link href="/live" className="text-sm text-white/70 hover:text-white">
                        ← Stages
                    </Link>
                    <span className="hidden h-5 w-px bg-white/15 sm:block" />
                    <AuthorAvatar author={live.host} className="size-9 border-white/20" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{live.title}</p>
                        <p className="truncate text-xs text-white/60">
                            <AuthorName author={live.host} />
                            {" · "}
                            {ended ? `Ended ${timeAgo(live.ended_at ?? live.started_at)}` : `Started ${timeAgo(live.started_at)}`}
                        </p>
                    </div>
                    <span className={`rounded px-2 py-1 text-xs font-semibold ${ended ? "bg-white/15" : "bg-brand-primary"}`}>
                        {ended ? "REPLAY" : "LIVE"}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs">
                        <LookIcon name="popular" tone="white" className="size-4" />
                        {live.viewer_count} watching
                    </span>
                    {isHost && recording && !ended && (
                        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold">Recording</span>
                    )}
                    {isHost && !ended && (
                        <button
                            type="button"
                            onClick={() => setConfirm(true)}
                            className="rounded bg-error px-3 py-1.5 text-sm font-semibold text-white"
                        >
                            End stage
                        </button>
                    )}
                </div>
            </header>

            {error && (
                <p className="container mx-auto px-4 pt-4 text-sm text-error sm:px-6">{error}</p>
            )}
            <div className="container mx-auto grid gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)_320px]">
                <aside className="order-3 space-y-3 lg:order-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-white/55">Pinned products</p>
                    {live.products.length === 0 && (
                        <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm text-white/60">No products on this stage.</p>
                    )}
                    <div className="space-y-2">
                        {live.products.map((product) => {
                            const featured = live.featured_product?.id === product.id;
                            return (
                                <div
                                    key={product.id}
                                    className={`rounded-xl border p-3 ${
                                        featured ? "border-brand-primary bg-brand-primary/20" : "border-white/10 bg-white/5"
                                    }`}
                                >
                                    <div className="flex gap-3">
                                        {product.thumbnail ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={product.thumbnail} alt="" className="size-12 rounded-lg bg-white object-contain" />
                                        ) : (
                                            <span className="size-12 rounded-lg bg-white/10" />
                                        )}
                                        <div className="min-w-0">
                                            <p className="line-clamp-2 text-sm font-medium">{product.name}</p>
                                            <p className="mt-1 text-xs text-white/70">{formatTaka(product.price)}</p>
                                        </div>
                                    </div>
                                    <div className="mt-3 flex gap-2">
                                        <a
                                            href={`${STOREFRONT_URL}/shop/${product.slug}`}
                                            className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                                        >
                                            View
                                        </a>
                                        {isHost && !ended && (
                                            <button
                                                type="button"
                                                onClick={() => void feature(product.id)}
                                                className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20"
                                            >
                                                {featured ? "Featured" : "Feature"}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>

                <section className="relative order-1 overflow-hidden rounded-2xl border border-white/10 bg-black lg:order-2">
                    {isHost && !ended ? (
                        <HostCamera
                            enabled
                            onStream={startRecording}
                            className="min-h-[58vh] w-full rounded-none lg:min-h-[70vh]"
                        />
                    ) : isFile && playback ? (
                        <VideoPlayer src={playback} className="min-h-[58vh] w-full lg:min-h-[70vh]" />
                    ) : playback ? (
                        <iframe
                            title="Live playback"
                            src={playback}
                            className="h-full min-h-[58vh] w-full lg:min-h-[70vh]"
                            allow="autoplay; encrypted-media"
                        />
                    ) : (
                        <div className="grid min-h-[58vh] place-items-center px-8 text-center lg:min-h-[70vh]">
                            <div>
                                <AuthorAvatar author={live.host} className="mx-auto size-16 border-white/20" />
                                <p className="mt-4 text-3xl font-semibold">{live.title}</p>
                                <p className="mt-3 max-w-md text-sm text-white/70">
                                    {ended
                                        ? "This stage has ended. There is no saved video for this replay."
                                        : `${displayName(live.host)} is on stage. Chat and pinned products stay live in this room.`}
                                </p>
                            </div>
                        </div>
                    )}
                    {live.featured_product && (
                        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-black/70 p-3 backdrop-blur">
                            <div className="flex min-w-0 items-center gap-3">
                                {live.featured_product.thumbnail ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={live.featured_product.thumbnail}
                                        alt=""
                                        className="size-11 rounded-lg bg-white object-contain"
                                    />
                                ) : (
                                    <LookIcon name="pinned-product" tone="white" />
                                )}
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Featured</p>
                                    <p className="truncate">{live.featured_product.name}</p>
                                </div>
                            </div>
                            <p className="shrink-0 font-semibold">{formatTaka(live.featured_product.price)}</p>
                        </div>
                    )}
                </section>

                <aside className="order-2 flex min-h-[50vh] flex-col rounded-2xl border border-white/10 bg-white/5 p-4 lg:order-3 lg:min-h-[70vh]">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-white/60">
                        <LookIcon name="comment" tone="white" />
                        Live chat
                    </p>
                    <div className="mt-3 flex-1 space-y-3 overflow-y-auto">
                        {messages.length === 0 && (
                            <p className="text-sm text-white/50">Say hello. Notes from the room show up here.</p>
                        )}
                        {messages.map((message) => (
                            <div key={message.id} className="flex gap-2">
                                <AuthorAvatar author={message.author} className="size-8 border-white/15" />
                                <p className="min-w-0 text-sm leading-5">
                                    <span className="font-medium text-white/80">{displayName(message.author)}</span>
                                    <span className="mt-0.5 block text-white">{message.body}</span>
                                </p>
                            </div>
                        ))}
                        <div ref={chatEnd} />
                    </div>
                    {live.status === "live" && (
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(send)} className="mt-3">
                                <FormField
                                    control={form.control}
                                    name="body"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormControl>
                                                <input
                                                    {...field}
                                                    placeholder={user ? "Say something…" : "Sign in to chat"}
                                                    className="w-full rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm outline-none placeholder:text-white/40 focus:border-brand-primary"
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </form>
                        </Form>
                    )}
                </aside>
            </div>
            {(saving || ending) && (
                <div className="fixed inset-x-0 bottom-4 z-80 mx-auto w-[min(28rem,calc(100%-2rem))] rounded-xl border border-white/15 bg-black/80 p-4">
                    <UploadProgress
                        value={saving ? saveProgress : 100}
                        label={saving ? "Saving the stage as a video" : "Ending the stage"}
                    />
                </div>
            )}
            <ConfirmDialog
                open={confirm}
                title="End this stage?"
                description="The camera recording is saved as a video. Chat stays readable, and this cannot be undone."
                confirmLabel="End stage"
                busy={ending}
                onCancel={() => !ending && setConfirm(false)}
                onConfirm={() => void endLive()}
            />
        </div>
    );
}
