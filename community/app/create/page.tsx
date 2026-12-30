"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImagePlus, X } from "lucide-react";
import { api, uploadApi } from "@/lib/api";
import { ImageCropDialog } from "@/components/upload/ImageCropDialog";
import { UploadProgress } from "@/components/upload/UploadProgress";
import { checkCommunityImage, checkCommunityVideo, COMMUNITY_IMAGE_PRESET, COMMUNITY_VIDEO_PRESET } from "@/lib/imagePresets";
import { createPostSchema, type CreatePostValues } from "@/lib/validators/community";
import type { CommunityPost, CommunityProduct } from "@/lib/types";
import { cn, formatTaka } from "@/lib/utils";
import { ProductPicker, ProductThumb } from "@/components/create/ProductPicker";
import { AudiencePicker } from "@/components/create/AudiencePicker";
import { PostCard } from "@/components/lookbook/PostCard";
import { VideoPlayer } from "@/components/lookbook/VideoPlayer";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnOutline, btnPrimary, card } from "@/lib/ui";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const MAX_PHOTOS = 6;
const MAX_TEXT = 2000;

type Picked = { id: string; kind: "image" | "video"; file: File; url: string };

export default function CreatePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const [media, setMedia] = useState<Picked[]>([]);
  const [removed, setRemoved] = useState<{ item: Picked; index: number } | null>(null);
  const [product, setProduct] = useState<CommunityProduct | null>(null);
  const [picking, setPicking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"idle" | "posting" | "uploading">("idle");
  const [progress, setProgress] = useState(0);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [startedAt] = useState(() => new Date().toISOString());
  const form = useForm<CreatePostValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: { body: "", product_id: "", audience: "public" },
  });
  const body = useWatch({ control: form.control, name: "body" });
  const audience = useWatch({ control: form.control, name: "audience" });
  const busy = step !== "idle";
  const photos = media.filter((item) => item.kind === "image");
  const video = media.find((item) => item.kind === "video");
  const empty = !body.trim() && media.length === 0 && !product;

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    const made = urls.current;
    return () => made.splice(0).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function addFiles(files: Iterable<File>) {
    setError(null);
    setRemoved(null);
    const next = [...media];
    const queued: File[] = [];
    let problem: string | null = null;
    for (const file of files) {
      const kind = file.type.startsWith("video/") ? "video" : "image";
      const photoCount = next.filter((item) => item.kind === "image").length + cropQueue.length + queued.length;
      const full =
        kind === "video"
          ? next.some((item) => item.kind === "video") && "A post can have one video. Remove the current one first."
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
    setMedia(next);
    if (queued.length > 0) setCropQueue((queue) => [...queue, ...queued]);
    setError(problem);
  }

  function addCropped(file: File) {
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setMedia((current) => [...current, { id: url, kind: "image", file, url }]);
    setCropQueue((queue) => queue.slice(1));
  }

  function remove(item: Picked) {
    setRemoved({ item, index: media.indexOf(item) });
    setMedia(media.filter((other) => other.id !== item.id));
  }

  function undoRemove() {
    if (!removed) return;
    setMedia(media.toSpliced(removed.index, 0, removed.item));
    setRemoved(null);
  }

  function pickProduct(next: CommunityProduct | null) {
    setProduct(next);
    form.setValue("product_id", next?.id ?? "");
    setPicking(false);
  }

  async function onSubmit(values: CreatePostValues) {
    if (empty) {
      setError("Write something, or add a photo, a video or a product.");
      return;
    }
    setStep("posting");
    setError(null);
    let createdId: string | null = null;
    try {
      const { post } = await api<{ post: { id: string; slug: string } }>("v1/community/posts", {
        method: "POST",
        body: JSON.stringify({
          body: values.body.trim(),
          product_id: values.product_id || null,
          audience: values.audience,
          media_pending: media.length > 0,
        }),
      });
      if (media.length > 0) {
        createdId = post.id;
        setStep("uploading");
        setProgress(0);
        const upload = new FormData();
        photos.forEach((item) => upload.append("images", item.file));
        if (video) upload.append("video", video.file);
        await uploadApi(`v1/community/posts/${post.id}/media`, upload, setProgress);
      }
      router.push(`/posts/${post.slug}`);
    } catch (err) {
      // Do not leave a post online without its pictures. Everything stays here for another try.
      if (createdId) await api(`v1/community/posts/${createdId}`, { method: "DELETE" }).catch(() => undefined);
      setError(err instanceof Error ? err.message : "Could not publish");
      setStep("idle");
    }
  }

  if (!user) return <p className="text-sm text-text-secondary">Opening…</p>;

  const preview: CommunityPost = {
    id: "preview",
    slug: "preview",
    body: body.trim() || (media.length > 0 ? "" : "Your text shows here"),
    kind: "text",
    audience: audience ?? "public",
    published: true,
    like_count: 0,
    comment_count: 0,
    liked: false,
    created_at: startedAt,
    live: null,
    author: user.author,
    product,
    media: [...photos, ...(video ? [video] : [])].map((item) => ({
      id: item.id,
      kind: item.kind,
      url: item.url,
      mime_type: item.file.type,
      width: null,
      height: null,
    })),
  };
  const tool =
    "inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-primary disabled:cursor-default disabled:opacity-50";

  function browse(accept: string) {
    const input = fileRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  }

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-8 pb-20 lg:grid-cols-[minmax(0,1fr)_320px] lg:pb-0">
      <section>
        <h1 className="mb-4 text-2xl font-semibold">Create a post</h1>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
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
                  <p className="text-xs text-text-secondary">Choose who can see this post</p>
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

              {photos.length > 0 && (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {photos.map((item, index) => (
                    <li key={item.id} className="relative aspect-square overflow-hidden rounded-lg border border-border-default bg-bg-subtle">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.url} alt={`Photo ${index + 1}`} className="size-full object-cover" />
                      <button
                        type="button"
                        onClick={() => remove(item)}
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
                    onClick={() => remove(video)}
                    aria-label="Remove video"
                    className="absolute right-2 top-2 z-10 grid size-8 cursor-pointer place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
              )}
              {media.length === 0 && (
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
              {removed && (
                <p role="status" className="text-sm text-text-secondary">
                  {removed.item.kind === "video" ? "Video" : "Photo"} removed.{" "}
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
                disabled={busy || Boolean(video)}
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
                <span
                  className={cn("text-xs tabular-nums", body.length > MAX_TEXT ? "font-semibold text-error" : "text-text-secondary")}
                >
                  {body.length}/{MAX_TEXT}
                </span>
                <button disabled={busy || empty} className={cn(btnPrimary, "rounded-full px-6")}>
                  {step === "posting" ? "Posting…" : step === "uploading" ? "Uploading…" : "Post"}
                </button>
              </div>
            </div>
          </form>
        </Form>
      </section>

      <aside aria-label="Preview" className="lg:sticky lg:top-6">
        <h2 className="mb-4 text-sm font-semibold leading-8 text-text-secondary">Preview</h2>
        {/* Looks like the real card, but nothing in it can be clicked. */}
        <div inert>
          <PostCard post={preview} onChange={() => {}} />
        </div>
      </aside>
    </div>
  );
}
