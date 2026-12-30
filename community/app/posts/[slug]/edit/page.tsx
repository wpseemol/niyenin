"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { api, uploadApi } from "@/lib/api";
import { ImageCropDialog } from "@/components/upload/ImageCropDialog";
import { UploadProgress } from "@/components/upload/UploadProgress";
import {
  checkCommunityImage,
  checkCommunityVideo,
  COMMUNITY_IMAGE_PRESET,
  COMMUNITY_VIDEO_PRESET,
} from "@/lib/imagePresets";
import { createPostSchema, type CreatePostValues } from "@/lib/validators/community";
import type { CommunityMedia, CommunityPost, CommunityProduct } from "@/lib/types";
import { cn, formatTaka } from "@/lib/utils";
import { ProductPicker, ProductThumb } from "@/components/create/ProductPicker";
import { AudiencePicker } from "@/components/create/AudiencePicker";
import { VideoPlayer } from "@/components/lookbook/VideoPlayer";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnOutline, btnPrimary, card } from "@/lib/ui";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const MAX_PHOTOS = 6;
const MAX_TEXT = 2000;

type Fresh = { id: string; kind: "image" | "video"; file: File; url: string };
type PostResponse = { post: CommunityPost };

export default function EditPostPage() {
  const { slug: key } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [kept, setKept] = useState<CommunityMedia[]>([]);
  const [removed, setRemoved] = useState<CommunityMedia[]>([]);
  const [fresh, setFresh] = useState<Fresh[]>([]);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [product, setProduct] = useState<CommunityProduct | null>(null);
  const [picking, setPicking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"idle" | "saving" | "uploading">("idle");
  const [progress, setProgress] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const form = useForm<CreatePostValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: { body: "", product_id: "", audience: "public" },
  });
  const body = useWatch({ control: form.control, name: "body" });
  const busy = step !== "idle";

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    let cancelled = false;
    api<PostResponse>(`v1/community/posts/${encodeURIComponent(key)}`)
      .then((response) => {
        if (cancelled) return;
        setPost(response.post);
        setKept(response.post.media);
        setProduct(response.post.product);
        form.reset({
          body: response.post.body,
          product_id: response.post.product?.id ?? "",
          audience: response.post.audience ?? "public",
        });
        if (response.post.slug !== key) {
          router.replace(`/posts/${response.post.slug}/edit`, { scroll: false });
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setLoadError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [key, router, form]);

  useEffect(() => {
    const made = urls.current;
    return () => made.splice(0).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const photos = [...kept.filter((item) => item.kind === "image"), ...fresh.filter((item) => item.kind === "image")];
  const keptVideo = kept.find((item) => item.kind === "video") ?? null;
  const freshVideo = fresh.find((item) => item.kind === "video") ?? null;
  const video = keptVideo ?? freshVideo;
  const hasVideo = Boolean(video);
  const empty = !body.trim() && kept.length === 0 && fresh.length === 0 && !product;

  async function addFiles(files: Iterable<File>) {
    setError(null);
    const queued: File[] = [];
    let problem: string | null = null;
    const next = [...fresh];
    for (const file of files) {
      const kind = file.type.startsWith("video/") ? "video" : "image";
      const photoCount =
        kept.filter((item) => item.kind === "image").length +
        next.filter((item) => item.kind === "image").length +
        cropQueue.length +
        queued.length;
      const videoTaken = kept.some((item) => item.kind === "video") || next.some((item) => item.kind === "video");
      const full =
        kind === "video"
          ? videoTaken && "A post can have one video. Remove the current one first."
          : photoCount >= MAX_PHOTOS && `A post can have up to ${MAX_PHOTOS} photos.`;
      const reason = full || (kind === "video" ? checkCommunityVideo(file) : await checkCommunityImage(file));
      if (reason) {
        problem ??= full ? reason : `${file.name}: ${reason}`;
        continue;
      }
      if (kind === "image") {
        queued.push(file);
        continue;
      }
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      next.push({ id: url, kind, file, url });
    }
    setFresh(next);
    if (queued.length > 0) setCropQueue((queue) => [...queue, ...queued]);
    setError(problem);
  }

  function addCropped(file: File) {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setFresh((current) => [...current, { id: url, kind: "image", file, url }]);
    setCropQueue((queue) => queue.slice(1));
  }

  function dropKept(item: CommunityMedia) {
    setKept((current) => current.filter((other) => other.id !== item.id));
    setRemoved((current) => [...current, item]);
  }

  function dropFresh(item: Fresh) {
    setFresh((current) => current.filter((other) => other.id !== item.id));
  }

  function undoRemove() {
    const last = removed[removed.length - 1];
    if (!last) return;
    const order = post?.media.map((item) => item.id) ?? [];
    setKept((current) =>
      [...current, last].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
    );
    setRemoved((current) => current.slice(0, -1));
  }

  function pickProduct(next: CommunityProduct | null) {
    setProduct(next);
    form.setValue("product_id", next?.id ?? "");
    setPicking(false);
  }

  async function save(values: CreatePostValues) {
    if (!post) return;
    if (empty) {
      setError("Write something, or keep a photo, a video or a product.");
      return;
    }
    if (removed.length > 0 && !confirmRemove) {
      setConfirmRemove(true);
      return;
    }
    setConfirmRemove(false);
    setStep("saving");
    setError(null);
    try {
      await api(`v1/community/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          body: values.body.trim(),
          product_id: values.product_id || null,
          audience: values.audience,
        }),
      });
      const uploadFresh = async () => {
        if (fresh.length === 0) return;
        setStep("uploading");
        setProgress(0);
        const upload = new FormData();
        fresh.filter((item) => item.kind === "image").forEach((item) => upload.append("images", item.file));
        const video = fresh.find((item) => item.kind === "video");
        if (video) upload.append("video", video.file);
        await uploadApi(`v1/community/posts/${post.id}/media`, upload, setProgress);
      };
      const dropRemoved = async () => {
        for (const item of removed) {
          await api(`v1/community/posts/${post.id}/media/${item.id}`, { method: "DELETE" });
        }
      };
      const serverPhotos =
        kept.filter((item) => item.kind === "image").length +
        removed.filter((item) => item.kind === "image").length;
      const newPhotos = fresh.filter((item) => item.kind === "image").length;
      const serverHasVideo =
        kept.some((item) => item.kind === "video") || removed.some((item) => item.kind === "video");
      const newVideo = fresh.some((item) => item.kind === "video");
      // A full post cannot take the replacement until the old file is gone.
      const mustFreeSpace = serverPhotos + newPhotos > MAX_PHOTOS || (serverHasVideo && newVideo);
      if (mustFreeSpace) {
        await dropRemoved();
        await uploadFresh();
      } else {
        await uploadFresh();
        await dropRemoved();
      }
      const saved = await api<PostResponse>(`v1/community/posts/${post.id}`);
      if (!saved.post.body.trim() && !saved.post.product && saved.post.media.length === 0) {
        throw new Error("Write something, or keep a photo, a video or a product.");
      }
      router.push(`/posts/${post.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setStep("idle");
    }
  }

  if (loadError) {
    return (
      <div className={`${card} mx-auto max-w-lg px-6 py-14 text-center`}>
        <h1 className="text-xl font-semibold">We could not open this post</h1>
        <p className="mt-2 text-sm text-text-secondary">{loadError}</p>
        <Link href="/" className={`${btnPrimary} mt-5`}>
          Back to the lookbook
        </Link>
      </div>
    );
  }

  if (!user || !post) return <p className="text-sm text-text-secondary">Opening…</p>;

  if (user.id !== post.author.id) {
    return (
      <div className={`${card} mx-auto max-w-lg px-6 py-14 text-center`}>
        <h1 className="text-xl font-semibold">Only the author can edit this post</h1>
        <Link href={`/posts/${post.slug}`} className={`${btnPrimary} mt-5`}>
          Back to the post
        </Link>
      </div>
    );
  }

  const tool =
    "inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-primary disabled:cursor-default disabled:opacity-50";

  function browse(accept: string) {
    const input = fileRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  }

  const photoTiles = [
    ...kept
      .filter((item) => item.kind === "image")
      .map((item) => ({ key: `kept-${item.id}`, url: item.url, kept: item, fresh: null as Fresh | null })),
    ...fresh
      .filter((item) => item.kind === "image")
      .map((item) => ({ key: item.id, url: item.url, kept: null as CommunityMedia | null, fresh: item })),
  ];

  return (
    <div className="mx-auto max-w-3xl pb-20 lg:pb-0">
      <h1 className="mb-4 text-2xl font-semibold">Edit post</h1>
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((values) => void save(values))}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!busy) void addFiles([...event.dataTransfer.files]);
          }}
          className={cn(card, "transition-colors", dragging && "border-brand-primary")}
        >
          <fieldset disabled={busy} className="min-w-0 space-y-4 p-5">
            <div className="flex items-center gap-3">
              <AuthorAvatar author={user.author} className="size-11" />
              <div className="min-w-0">
                <AuthorName author={user.author} className="text-sm font-semibold" />
                <p className="text-xs text-text-secondary">The link stays the same</p>
              </div>
            </div>

            <AudiencePicker control={form.control} />

            <FormField
              control={form.control}
              name="body"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">Text</FormLabel>
                  <FormControl>
                    <textarea
                      {...field}
                      rows={4}
                      placeholder="What do you want to share?"
                      className="field-sizing-content max-h-96 min-h-28 w-full resize-none bg-transparent text-lg leading-relaxed text-text-primary outline-none placeholder:text-text-secondary"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {photoTiles.length > 0 && (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photoTiles.map((item, index) => (
                  <li key={item.key} className="relative aspect-square overflow-hidden rounded-lg border border-border-default bg-bg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={() => (item.kept ? dropKept(item.kept) : item.fresh && dropFresh(item.fresh))}
                      aria-label={`Remove photo ${index + 1}`}
                      className="absolute right-1.5 top-1.5 grid size-7 cursor-pointer place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <X aria-hidden className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {video && (
              <div className="relative overflow-hidden rounded-xl border border-border-default bg-black">
                <VideoPlayer key={video.url} src={video.url} className="max-h-80 w-full" />
                <button
                  type="button"
                  onClick={() => (keptVideo ? dropKept(keptVideo) : freshVideo && dropFresh(freshVideo))}
                  aria-label="Remove video"
                  className="absolute right-2 top-2 z-10 grid size-8 cursor-pointer place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            )}
            {photoTiles.length === 0 && !video && (
              <button
                type="button"
                onClick={() => browse(`${COMMUNITY_IMAGE_PRESET.accept},${COMMUNITY_VIDEO_PRESET.accept}`)}
                className={cn(
                  "flex w-full cursor-pointer flex-col items-center rounded-xl border border-dashed border-text-secondary/50 px-4 py-8 text-center transition-colors hover:border-brand-primary hover:bg-bg-subtle focus-visible:outline-2 focus-visible:outline-brand-primary",
                  dragging && "border-brand-primary bg-brand-tint",
                )}
              >
                <ImagePlus aria-hidden strokeWidth={1.5} className="size-8 text-brand-primary" />
                <span className="mt-2 text-sm font-semibold">Add photos or a video</span>
                <span className="mt-0.5 text-sm text-text-secondary">Drop them here or click to choose</span>
              </button>
            )}
            {removed.length > 0 && (
              <p role="status" className="text-sm text-text-secondary">
                {removed[removed.length - 1]?.kind === "video" ? "Video" : "Photo"} removed.{" "}
                <button type="button" onClick={undoRemove} className="cursor-pointer font-semibold text-brand-primary hover:underline">
                  Undo
                </button>
              </p>
            )}
            <p className="text-xs leading-5 text-text-secondary">
              Photos, up to {MAX_PHOTOS}: {COMMUNITY_IMAGE_PRESET.hint}
              <br />
              Video: {COMMUNITY_VIDEO_PRESET.hint}
            </p>

            {product && (
              <div className="flex items-center gap-3 rounded-xl border border-border-default bg-bg-subtle p-3">
                <ProductThumb product={product} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="line-clamp-2 font-medium leading-snug">{product.name}</p>
                  <p className="mt-0.5 font-semibold tabular-nums">{formatTaka(product.price)}</p>
                </div>
                <button type="button" onClick={() => setPicking(true)} className={btnOutline}>
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => pickProduct(null)}
                  aria-label="Take the product off this post"
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded text-text-secondary hover:text-text-primary"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
            )}
            {picking && <ProductPicker onPick={pickProduct} />}

            <input
              ref={fileRef}
              type="file"
              multiple
              aria-label="Photos or a video"
              className="hidden"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                void addFiles(files);
              }}
            />
          </fieldset>

          {error && (
            <p role="alert" className="mx-5 mb-4 rounded-lg border border-error/20 bg-error/5 px-3 py-2 text-sm text-error">
              {error}
            </p>
          )}
          {step === "uploading" && (
            <div className="mx-5 mb-4">
              <UploadProgress value={progress} label="Uploading photos and video" />
            </div>
          )}
          {cropQueue[0] && (
            <ImageCropDialog
              file={cropQueue[0]}
              title="Crop photo"
              maxEdge={COMMUNITY_IMAGE_PRESET.maxEdge}
              maxBytes={COMMUNITY_IMAGE_PRESET.maxBytes}
              minEdge={COMMUNITY_IMAGE_PRESET.minEdge}
              onCancel={() => setCropQueue((queue) => queue.slice(1))}
              onConfirm={addCropped}
            />
          )}

          <div className="flex flex-wrap items-center gap-1 border-t border-border-default px-3 py-3">
            <button
              type="button"
              disabled={busy || photos.length >= MAX_PHOTOS}
              onClick={() => browse(COMMUNITY_IMAGE_PRESET.accept)}
              className={tool}
            >
              <LookIcon name="lookbook" />
              Photo
            </button>
            <button
              type="button"
              disabled={busy || hasVideo}
              onClick={() => browse(COMMUNITY_VIDEO_PRESET.accept)}
              className={tool}
            >
              <LookIcon name="video" />
              Video
            </button>
            <button
              type="button"
              disabled={busy}
              aria-expanded={picking}
              onClick={() => setPicking((open) => !open)}
              className={cn(tool, picking && "bg-bg-subtle text-text-primary")}
            >
              <LookIcon name="pinned-product" />
              Product
            </button>
            <div className="ml-auto flex items-center gap-3 pl-2">
              <span className={cn("text-xs tabular-nums", body.length > MAX_TEXT ? "font-semibold text-error" : "text-text-secondary")}>
                {body.length}/{MAX_TEXT}
              </span>
              <Link href={`/posts/${post.slug}`} className={btnOutline}>
                Cancel
              </Link>
              <button disabled={busy || empty} className={cn(btnPrimary, "rounded-full px-6")}>
                {step === "saving" ? "Saving…" : step === "uploading" ? "Uploading…" : "Save"}
              </button>
            </div>
          </div>
        </form>
      </Form>

      <ConfirmDialog
        open={confirmRemove}
        title={removed.length === 1 ? "Remove this attachment?" : `Remove ${removed.length} attachments?`}
        description="The photo or video leaves this post and cannot be put back after you save."
        confirmLabel="Save and remove"
        busy={busy}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void form.handleSubmit((values) => void save(values))()}
      />
    </div>
  );
}
