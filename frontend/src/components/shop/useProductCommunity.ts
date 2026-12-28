"use client";

import { useEffect, useState } from "react";
import { siteConfig } from "@/config/site";
import { apiFetch } from "@/lib/api";
import type { GalleryItem } from "./ProductImageZoom";

type ActivityResponse = {
    posts: {
        id: string;
        slug: string;
        media: { id: string; kind: "image" | "video"; url: string }[];
    }[];
    live: {
        id: string;
        title: string;
        vendor: { shop_name: string } | null;
    } | null;
};

export type ProductCommunity = {
    /** Photos and videos from community posts about this product. */
    media: GalleryItem[];
    /** The store's open live stage, if it is live right now. */
    live: { title: string; storeName: string | null; url: string } | null;
};

const EMPTY: ProductCommunity = { media: [], live: null };
const MAX_MEDIA = 8;
const REFRESH_MS = 60_000;

/**
 * Loaded in the browser, not with the cached page, so "Live now" is true when shown.
 * Checks again every minute while the tab is visible. The page works the same if it fails.
 */
export function useProductCommunity(slug: string): ProductCommunity {
    const [state, setState] = useState<{ slug: string; data: ProductCommunity } | null>(null);

    useEffect(() => {
        let cancelled = false;
        const base = siteConfig.communityUrl.replace(/\/$/, "");

        const load = async () => {
            if (document.visibilityState !== "visible") return;
            try {
                const { posts, live } = await apiFetch<ActivityResponse>(
                    `/api/v1/community/products/${encodeURIComponent(slug)}/activity`,
                );
                if (cancelled) return;
                setState({
                    slug,
                    data: {
                        media: posts
                            .flatMap((post) =>
                                post.media.map((item) => ({
                                    src: item.url,
                                    kind: item.kind,
                                    postUrl: `${base}/posts/${post.slug}`,
                                })),
                            )
                            .slice(0, MAX_MEDIA),
                        live: live
                            ? {
                                  title: live.title,
                                  storeName: live.vendor?.shop_name ?? null,
                                  url: `${base}/live/${live.id}`,
                              }
                            : null,
                    },
                });
            } catch {
                // Never leave an old "Live now" on the page when we can no longer check it.
                if (!cancelled) {
                    setState((now) => (now ? { ...now, data: { ...now.data, live: null } } : now));
                }
            }
        };

        void load();
        const timer = window.setInterval(() => void load(), REFRESH_MS);
        const onVisible = () => void load();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [slug]);

    return state?.slug === slug ? state.data : EMPTY;
}
