"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { CommunityLive } from "@/lib/types";
import { AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnPrimary, card } from "@/lib/ui";

export default function LiveIndexPage() {
  const [lives, setLives] = useState<CommunityLive[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ lives: CommunityLive[] }>("v1/community/lives")
      .then((data) => setLives(data.lives))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="pb-20">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Stages</p>
          <h1 className="mt-2 flex items-center gap-3 text-3xl font-semibold">
            <LookIcon name="stages" className="size-8" />
            Who is live
          </h1>
        </div>
        <Link href="/live/start" className={btnPrimary}>
          <LookIcon name="go-live" tone="white" />
          Open a stage
        </Link>
      </div>
      {error && <p className="mt-4 text-sm text-error">{error}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lives.map((live) => (
          <Link key={live.id} href={`/live/${live.id}`} className={`${card} p-5 transition-colors hover:border-brand-primary`}>
            <span className="rounded bg-brand-primary px-2 py-0.5 text-xs font-semibold text-white">LIVE</span>
            <h2 className="mt-4 text-2xl font-semibold leading-tight">{live.title}</h2>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-text-secondary">
              <LookIcon name="popular" />
              <AuthorName author={live.host} />
              <span className="shrink-0">· {live.viewer_count} watching</span>
            </p>
          </Link>
        ))}
      </div>
      {lives.length === 0 && !error && (
        <p className="mt-10 text-sm text-text-secondary">No stages are open. Vendors and members can start one.</p>
      )}
    </div>
  );
}
