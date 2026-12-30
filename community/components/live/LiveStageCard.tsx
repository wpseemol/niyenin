"use client";

import Link from "next/link";
import type { CommunityLive } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { card } from "@/lib/ui";

function stageCover(live: CommunityLive) {
  return live.featured_product?.thumbnail ?? live.products.find((product) => product.thumbnail)?.thumbnail ?? null;
}

/** Card for one live stage or a saved replay. */
export function LiveStageCard({
  live,
  compact,
}: {
  live: CommunityLive;
  compact?: boolean;
}) {
  const replay = live.status === "ended";
  const cover = stageCover(live);
  const when = replay ? (live.ended_at ?? live.started_at) : live.started_at;

  return (
    <Link
      href={`/live/${live.id}`}
      className={`${card} group overflow-hidden transition-colors hover:border-brand-primary ${compact ? "min-w-64" : ""}`}
    >
      <div className="relative aspect-video overflow-hidden bg-[#002603]">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="size-full object-cover opacity-90 transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <div className="grid size-full place-items-center">
            <AuthorAvatar author={live.host} className="size-16 border-white/20" />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-linear-to-t from-black/70 to-transparent" />
        <div className="absolute left-3 top-3 flex items-center gap-2">
          {replay ? (
            <span className="inline-flex items-center gap-1 rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
              <LookIcon name="video" tone="white" className="size-3.5" />
              Replay
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded bg-brand-primary px-2 py-0.5 text-xs font-semibold text-white">
              <span className="size-1.5 animate-pulse rounded-full bg-white" />
              LIVE
            </span>
          )}
        </div>
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-xs text-white">
          <LookIcon name="popular" tone="white" className="size-3.5" />
          {live.viewer_count}
        </span>
      </div>
      <div className={compact ? "p-3" : "p-4"}>
        <h2 className={`font-semibold leading-snug text-text-primary ${compact ? "line-clamp-2 text-base" : "line-clamp-2 text-lg"}`}>
          {live.title}
        </h2>
        <div className="mt-3 flex items-center gap-2">
          <AuthorAvatar author={live.host} className="size-8" />
          <div className="min-w-0">
            <AuthorName author={live.host} className="text-sm font-medium" />
            <p className="text-xs text-text-secondary">
              {replay ? `Ended ${timeAgo(when)}` : `Started ${timeAgo(when)}`}
              {live.products.length > 0 ? ` · ${live.products.length} pinned` : ""}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function LiveStageCardSkeleton({ compact }: { compact?: boolean }) {
  return (
    <div className={`${card} overflow-hidden ${compact ? "min-w-64" : ""}`}>
      <div className="aspect-video animate-pulse bg-bg-subtle" />
      <div className="space-y-3 p-4">
        <div className="h-5 w-3/4 animate-pulse rounded bg-bg-subtle" />
        <div className="h-8 w-1/2 animate-pulse rounded bg-bg-subtle" />
      </div>
    </div>
  );
}
