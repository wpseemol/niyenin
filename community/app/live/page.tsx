"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { CommunityLive } from "@/lib/types";
import { displayName } from "@/lib/utils";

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
          <p className="text-[11px] uppercase tracking-[0.22em] text-ink/40">Stages</p>
          <h1 className="mt-2 font-serif text-4xl">Who is live</h1>
        </div>
        <Link href="/live/start" className="rounded-full bg-live px-4 py-2 text-sm text-white">
          Open a stage
        </Link>
      </div>
      {error && <p className="mt-4 text-sm text-live">{error}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lives.map((live) => (
          <Link key={live.id} href={`/live/${live.id}`} className="rounded-[28px] bg-ink p-5 text-paper">
            <span className="rounded-full bg-live px-2 py-0.5 text-xs">LIVE</span>
            <h2 className="mt-4 font-serif text-3xl leading-tight">{live.title}</h2>
            <p className="mt-2 text-sm text-paper/65">
              {displayName(live.host)} · {live.viewer_count} watching
            </p>
          </Link>
        ))}
      </div>
      {lives.length === 0 && !error && (
        <p className="mt-10 text-sm text-ink/50">No stages are open. Vendors and members can start one.</p>
      )}
    </div>
  );
}
