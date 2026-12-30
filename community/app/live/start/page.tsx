"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import { liveStartSchema, type LiveStartValues } from "@/lib/validators/community";
import type { CommunityProduct } from "@/lib/types";
import { formatTaka } from "@/lib/utils";
import { ProductThumb } from "@/components/create/ProductPicker";
import { HostCamera } from "@/components/live/HostCamera";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnOutline, btnPrimary, card, inputClass } from "@/lib/ui";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

export default function StartLivePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [products, setProducts] = useState<CommunityProduct[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<LiveStartValues>({
    resolver: zodResolver(liveStartSchema),
    defaultValues: { title: "", playback_url: "" },
  });

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    api<{ products: CommunityProduct[] }>("v1/community/products?limit=20")
      .then((data) => setProducts(data.products))
      .catch(() => setProducts([]));
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((product) => product.name.toLowerCase().includes(q));
  }, [products, query]);

  async function onSubmit(values: LiveStartValues) {
    setError(null);
    setBusy(true);
    try {
      const data = await api<{ live: { id: string } }>("v1/community/lives", {
        method: "POST",
        body: JSON.stringify({
          title: values.title,
          playback_url: values.playback_url || null,
          product_ids: picked,
        }),
      });
      router.push(`/live/${data.live.id}`);
    } catch (err) {
      const typed = err as Error & { code?: string };
      setError(typed.message);
      setBusy(false);
    }
  }

  if (loading || !user) {
    return <p className="text-sm text-text-secondary">Opening the studio…</p>;
  }

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Go live</p>
          <h1 className="mt-2 text-3xl font-semibold">Open a stage</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">
            Check the camera, name the stage, and pin up to 8 products. When you end the stage, it is kept as a video replay.
          </p>
        </div>
        <Link href="/live" className={btnOutline}>
          Back to stages
        </Link>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className={`${card} overflow-hidden`}>
          <HostCamera enabled className="aspect-video w-full rounded-none" />
          <div className="flex items-center gap-3 p-4">
            <AuthorAvatar author={user.author} />
            <div className="min-w-0">
              <AuthorName author={user.author} className="text-sm font-semibold" />
              <p className="text-xs text-text-secondary">The camera records on this device. Ending the stage saves a video, max 40 MB.</p>
            </div>
          </div>
        </section>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className={`${card} space-y-5 p-5 sm:p-6`}>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Stage title</FormLabel>
                  <FormControl>
                    <input {...field} placeholder="What are you showing?" className={inputClass} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                <LookIcon name="pinned-product" />
                Pin products
              </p>
              <p className="mt-1 text-xs text-text-secondary">The first pin is featured on the stage. {picked.length}/8 selected.</p>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search products"
                aria-label="Search products"
                className={`${inputClass} mt-3`}
              />
              <div className="mt-3 grid max-h-72 gap-2 overflow-y-auto">
                {shown.map((product) => {
                  const on = picked.includes(product.id);
                  return (
                    <button
                      key={product.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setPicked((current) =>
                          on ? current.filter((id) => id !== product.id) : current.length < 8 ? [...current, product.id] : current,
                        )
                      }
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm ${
                        on ? "border-brand-primary bg-brand-tint" : "border-border-default bg-bg-subtle"
                      }`}
                    >
                      <ProductThumb product={product} />
                      <span className="line-clamp-2 min-w-0 flex-1">{product.name}</span>
                      <span className="shrink-0 font-semibold tabular-nums">{formatTaka(product.price)}</span>
                    </button>
                  );
                })}
                {shown.length === 0 && (
                  <p className="px-1 py-6 text-center text-sm text-text-secondary">No product matches that search.</p>
                )}
              </div>
            </div>

            <details className="rounded-xl border border-border-default bg-bg-subtle px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium">Already streaming somewhere else?</summary>
              <FormField
                control={form.control}
                name="playback_url"
                render={({ field }) => (
                  <FormItem className="mt-3">
                    <FormLabel className="flex items-center gap-2">
                      <LookIcon name="link" />
                      Playback link (optional)
                    </FormLabel>
                    <FormControl>
                      <input {...field} placeholder="https://" className={inputClass} />
                    </FormControl>
                    <FormDescription>HLS, MP4, or a page you already stream to. Viewers play this on the stage.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </details>

            {error && <p className="text-sm text-error">{error}</p>}
            <button className={`${btnPrimary} w-full`} disabled={busy}>
              <LookIcon name="go-live" tone="white" />
              {busy ? "Opening…" : "Start stage"}
            </button>
          </form>
        </Form>
      </div>
    </div>
  );
}
