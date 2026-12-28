"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityProduct } from "@/lib/types";
import { formatTaka } from "@/lib/utils";
import { inputClass } from "@/lib/ui";

export function ProductThumb({ product }: { product: CommunityProduct }) {
  return product.thumbnail ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={product.thumbnail}
      alt=""
      className="size-11 shrink-0 rounded-lg border border-border-default bg-white object-contain p-0.5"
    />
  ) : (
    <span aria-hidden className="size-11 shrink-0 rounded-lg border border-border-default bg-bg-subtle" />
  );
}

/** Search the shop and pick one product. */
export function ProductPicker({ onPick }: { onPick: (product: CommunityProduct) => void }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ products: CommunityProduct[]; failed: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api<{ products: CommunityProduct[] }>(`v1/community/products?${new URLSearchParams({ q: q.trim(), limit: "8" })}`)
        .then((data) => !cancelled && setResult({ products: data.products, failed: false }))
        .catch(() => !cancelled && setResult({ products: [], failed: true }));
    }, q ? 250 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [q]);

  return (
    <div className="rounded-xl border border-border-default p-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" />
        <input
          type="search"
          autoFocus
          value={q}
          maxLength={80}
          onChange={(event) => setQ(event.target.value)}
          // Enter must not publish the post.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
          placeholder="Search products"
          aria-label="Search products"
          className={`${inputClass} pl-9`}
        />
      </div>
      <ul className="mt-2 max-h-64 overflow-y-auto">
        {result?.products.map((product) => (
          <li key={product.id}>
            <button
              type="button"
              onClick={() => onPick(product)}
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg p-2 text-left text-sm transition-colors hover:bg-bg-subtle focus-visible:outline-2 focus-visible:outline-brand-primary"
            >
              <ProductThumb product={product} />
              <span className="line-clamp-2 min-w-0 flex-1">{product.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{formatTaka(product.price)}</span>
            </button>
          </li>
        ))}
      </ul>
      {(!result || result.products.length === 0) && (
        <p className="px-2 py-4 text-center text-sm text-text-secondary">
          {!result ? "Loading products…" : result.failed ? "Could not load products. Try again." : "No product found."}
        </p>
      )}
    </div>
  );
}
