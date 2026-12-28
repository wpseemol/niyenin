"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import { liveStartSchema, type LiveStartValues } from "@/lib/validators/community";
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

export default function StartLivePage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [products, setProducts] = useState<CommunityProduct[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LiveStartValues>({
    resolver: zodResolver(liveStartSchema),
    defaultValues: { title: "", playback_url: "" },
  });

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    api<{ products: CommunityProduct[] }>("v1/community/products?limit=12")
      .then((data) => setProducts(data.products))
      .catch(() => setProducts([]));
  }, []);

  async function onSubmit(values: LiveStartValues) {
    setError(null);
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
    }
  }

  return (
    <div className="mx-auto max-w-2xl pb-20">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Stage</p>
      <h1 className="mt-2 text-3xl font-semibold">Open a live</h1>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        Anyone signed in can host. Pin products, talk in the margin, and share a playback link if you already stream elsewhere.
      </p>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className={`${card} mt-6 space-y-5 p-6`}>
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Stage title</FormLabel>
                <FormControl>
                  <input {...field} className={inputClass} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="playback_url"
            render={({ field }) => (
              <FormItem>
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
          <div>
            <p className="flex items-center gap-2 text-sm font-medium">
              <LookIcon name="pinned-product" />
              Pin products
            </p>
            <div className="mt-2 grid gap-2">
              {products.map((product) => {
                const on = picked.includes(product.id);
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() =>
                      setPicked((current) =>
                        on ? current.filter((id) => id !== product.id) : current.length < 8 ? [...current, product.id] : current,
                      )
                    }
                    className={`rounded border px-3 py-2 text-left text-sm ${on ? "border-brand-primary bg-brand-primary text-white" : "border-border-default bg-bg-subtle"}`}
                  >
                    {product.name} · {formatTaka(product.price)}
                  </button>
                );
              })}
            </div>
          </div>
          {error && <p className="text-sm text-error">{error}</p>}
          <button className={btnPrimary}>
            <LookIcon name="go-live" tone="white" />
            Start stage
          </button>
        </form>
      </Form>
    </div>
  );
}
