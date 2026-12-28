"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import { checkCommunityImage, checkCommunityVideo, COMMUNITY_IMAGE_PRESET, COMMUNITY_VIDEO_PRESET } from "@/lib/imagePresets";
import { createPostSchema, type CreatePostValues } from "@/lib/validators/community";
import type { CommunityProduct } from "@/lib/types";
import { formatTaka } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { LookIcon } from "@/components/ui/look-icon";
import { btnPrimary, card, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

export default function CreatePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [images, setImages] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [products, setProducts] = useState<CommunityProduct[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<CreatePostValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: { body: "", product_id: "" },
  });

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    api<{ products: CommunityProduct[] }>("v1/community/products?limit=8")
      .then((data) => setProducts(data.products))
      .catch(() => setProducts([]));
  }, []);

  async function onImages(files: FileList | null) {
    if (!files) return;
    const next: File[] = [];
    for (const file of Array.from(files).slice(0, 6)) {
      const problem = await checkCommunityImage(file);
      if (problem) {
        setError(problem);
        return;
      }
      next.push(file);
    }
    setError(null);
    setImages(next);
  }

  function onVideo(file: File | undefined) {
    if (!file) {
      setVideo(null);
      return;
    }
    const problem = checkCommunityVideo(file);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setVideo(file);
  }

  async function onSubmit(values: CreatePostValues) {
    if (!values.body.trim() && images.length === 0 && !video && !values.product_id) {
      setError("Write a note, add media, or pin a product.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api<{ post: { id: string; slug: string } }>("v1/community/posts", {
        method: "POST",
        body: JSON.stringify({
          body: values.body.trim(),
          product_id: values.product_id || null,
        }),
      });
      if (images.length || video) {
        const media = new FormData();
        images.forEach((file) => media.append("images", file));
        if (video) media.append("video", video);
        await api(`v1/community/posts/${created.post.id}/media`, { method: "POST", body: media });
      }
      router.push(`/posts/${created.post.slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 pb-20 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section>
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Studio</p>
        <h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold">
          <LookIcon name="fashion" className="size-8" />
          Make a look
        </h1>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className={`${card} mt-6 space-y-5 p-6`}>
            <FormField
              control={form.control}
              name="body"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note</FormLabel>
                  <FormControl>
                    <textarea
                      {...field}
                      rows={5}
                      placeholder="What should people notice?"
                      className={inputClass}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                <LookIcon name="lookbook" />
                Photos
              </p>
              <p className="mt-1 text-xs text-text-secondary">{COMMUNITY_IMAGE_PRESET.hint}</p>
              <input
                type="file"
                accept={COMMUNITY_IMAGE_PRESET.accept}
                multiple
                className="mt-2 block w-full text-sm"
                onChange={(event) => void onImages(event.target.files)}
              />
              {images.length > 0 && <p className="mt-2 text-xs text-text-secondary">{images.length} photo(s) ready</p>}
            </div>
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                <LookIcon name="video" />
                Film
              </p>
              <p className="mt-1 text-xs text-text-secondary">{COMMUNITY_VIDEO_PRESET.hint}</p>
              <input
                type="file"
                accept={COMMUNITY_VIDEO_PRESET.accept}
                className="mt-2 block w-full text-sm"
                onChange={(event) => onVideo(event.target.files?.[0])}
              />
            </div>
            <FormField
              control={form.control}
              name="product_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <LookIcon name="pinned-product" />
                    Pin a product
                  </FormLabel>
                  <FormControl>
                    <select {...field} className={inputClass}>
                      <option value="">No product</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} · {formatTaka(product.price)}
                        </option>
                      ))}
                    </select>
                  </FormControl>
                  <FormDescription>Optional. Shoppers can jump from the look to the product.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {error && <p className="text-sm text-error">{error}</p>}
            <button disabled={busy} className={btnPrimary}>
              {busy ? "Publishing…" : "Pin to lookbook"}
            </button>
          </form>
        </Form>
      </section>
      <aside className="rounded-xl border border-brand-primary bg-brand-tint p-6">
        <p className="text-xl font-semibold">Preview sits on the wall</p>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          Tall photos stay tall. Notes without media become large type cards. Films play in place.
        </p>
      </aside>
    </div>
  );
}
