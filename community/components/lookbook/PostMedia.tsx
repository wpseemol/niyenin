"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import type { CommunityPost } from "@/lib/types";
import { cn } from "@/lib/utils";

const arrow =
  "absolute top-1/2 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white";

/** Photos and film of one post, one at a time, with arrows and small previews. */
export function PostMedia({ post }: { post: CommunityPost }) {
  const [index, setIndex] = useState(0);
  const total = post.media.length;
  const item = post.media[index];
  if (!item) return null;
  const alt = post.product?.name ?? "Photo from this post";
  const go = (step: number) => setIndex((current) => (current + step + total) % total);

  return (
    <div>
      <div className="relative grid place-items-center overflow-hidden bg-bg-subtle">
        {item.kind === "video" ? (
          <video
            key={item.id}
            src={item.url}
            controls
            playsInline
            preload="metadata"
            className="max-h-[78vh] w-full bg-black"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={item.id}
            src={item.url}
            alt={total > 1 ? `${alt}, ${index + 1} of ${total}` : alt}
            width={item.width ?? undefined}
            height={item.height ?? undefined}
            className="h-auto max-h-[78vh] w-full object-contain"
          />
        )}
        {total > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous" className={cn(arrow, "left-3")}>
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next" className={cn(arrow, "right-3")}>
              <ChevronRight aria-hidden className="size-5" />
            </button>
            <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium tabular-nums text-white">
              {index + 1} / {total}
            </span>
          </>
        )}
      </div>
      {total > 1 && (
        <ul className="flex gap-2 overflow-x-auto p-3">
          {post.media.map((media, position) => (
            <li key={media.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(position)}
                aria-label={`Show ${media.kind === "video" ? "video" : "photo"} ${position + 1}`}
                aria-pressed={position === index}
                className={cn(
                  "relative block size-16 cursor-pointer overflow-hidden rounded-lg border-2 transition-opacity",
                  position === index ? "border-brand-primary" : "border-transparent opacity-65 hover:opacity-100",
                )}
              >
                {media.kind === "video" ? (
                  <>
                    <video src={`${media.url}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" />
                    <Play aria-hidden className="absolute inset-0 m-auto size-6 fill-white text-white drop-shadow" />
                  </>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={media.url} alt="" className="size-full object-cover" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
