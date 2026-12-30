"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { CommunityLive } from "@/lib/types";
import { LiveStageCard, LiveStageCardSkeleton } from "@/components/live/LiveStageCard";
import { LookIcon } from "@/components/ui/look-icon";
import { btnDark, btnPrimary, card } from "@/lib/ui";

export default function LiveIndexPage() {
  const [lives, setLives] = useState<CommunityLive[]>([]);
  const [replays, setReplays] = useState<CommunityLive[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await api<{ lives: CommunityLive[]; replays?: CommunityLive[] }>("v1/community/lives");
        if (cancelled) return;
        setLives(data.lives);
        setReplays(data.replays ?? []);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load stages");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-8 pb-20">
      <section className="overflow-hidden rounded-2xl border border-brand-primary bg-bg-subtle px-6 py-7 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Stages</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="flex items-center gap-3 text-3xl font-semibold leading-tight sm:text-4xl">
              <LookIcon name="stages" className="size-8" />
              Live from the market
            </h1>
            <p className="mt-3 text-sm leading-6 text-text-secondary">
              Watch a host pin products, talk with the room, and keep the stage. When a live ends, it stays here as a video replay.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/live/start" className={btnPrimary}>
              <LookIcon name="go-live" tone="white" />
              Go live
            </Link>
            <Link href="/" className={btnDark}>
              Lookbook
            </Link>
          </div>
        </div>
      </section>

      {error && <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">{error}</p>}

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">On stage now</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {loading ? "Checking who is live…" : lives.length === 1 ? "1 stage is open." : `${lives.length} stages are open.`}
            </p>
          </div>
        </div>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <LiveStageCardSkeleton />
            <LiveStageCardSkeleton />
            <LiveStageCardSkeleton />
          </div>
        ) : lives.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {lives.map((live) => (
              <LiveStageCard key={live.id} live={live} />
            ))}
          </div>
        ) : (
          <div className={`${card} border-dashed px-6 py-14 text-center`}>
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-brand-tint">
              <LookIcon name="go-live" className="size-7" />
            </span>
            <p className="mt-4 text-2xl font-semibold">No one is live</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-text-secondary">
              Open a stage with your camera, pin what you are showing, and let people watch from the lookbook.
            </p>
            <Link href="/live/start" className={`${btnPrimary} mt-5`}>
              <LookIcon name="go-live" tone="white" />
              Open a stage
            </Link>
          </div>
        )}
      </section>

      <section>
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <LookIcon name="video" className="size-6" />
            Saved as video
          </h2>
          <p className="mt-1 text-sm text-text-secondary">Ended stages stay here so people can watch them later.</p>
        </div>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <LiveStageCardSkeleton />
            <LiveStageCardSkeleton />
          </div>
        ) : replays.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {replays.map((live) => (
              <LiveStageCard key={live.id} live={live} />
            ))}
          </div>
        ) : (
          <div className={`${card} px-6 py-10 text-center`}>
            <p className="font-semibold">No replays yet</p>
            <p className="mt-2 text-sm text-text-secondary">When a host ends a stage, the recording appears in this row.</p>
          </div>
        )}
      </section>
    </div>
  );
}
