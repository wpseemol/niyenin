"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import type { CommunityLive, CommunityPost } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { LikeChange } from "@/components/lookbook/PostActions";
import { PostCard } from "@/components/lookbook/PostCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorLink, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnDark, btnOutline, btnPrimary, card } from "@/lib/ui";

type Tab = "all" | "following";

export function LookbookHome() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("all");
  const shown = user ? tab : "all";
  return (
    <LookbookFeed
      key={`${shown}:${q}`}
      q={q}
      tab={shown}
      onTab={(next) => (next === "following" && !user ? router.push("/login") : setTab(next))}
    />
  );
}

function LookbookFeed({ q, tab, onTab }: { q: string; tab: Tab; onTab: (tab: Tab) => void }) {
  const { user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [lives, setLives] = useState<CommunityLive[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...(tab === "following" ? { following: "1" } : {}) });
    api<{ posts: CommunityPost[]; lives: CommunityLive[] }>(`v1/community/feed?${params}`)
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setLives(data.lives);
        setError(null);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q, tab]);

  const makers = useMemo(() => {
    const seen = new Map<string, CommunityPost["author"]>();
    for (const post of posts) seen.set(post.author.id, post.author);
    return [...seen.values()].slice(0, 8);
  }, [posts]);

  function updatePost(id: string, change: LikeChange) {
    setPosts((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
  }

  return (
    <div className="grid gap-6 pb-20 lg:grid-cols-[minmax(0,1fr)_280px] lg:pb-0">
      <div className="space-y-6">
        <section className="overflow-hidden rounded-xl border border-brand-primary bg-bg-subtle px-6 py-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Niyenin Lookbook</p>
          <h1 className="mt-2 max-w-xl text-3xl font-semibold leading-tight text-text-primary sm:text-4xl">
            Looks, films, and live stages from the market.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-text-secondary">
            Share a note, a photo set, or a short film. Vendors and makers can open a stage and pin what they are showing.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/create" className={btnPrimary}>
              <LookIcon name="make" tone="white" />
              Make a post
            </Link>
            <Link href="/live/start" className={btnDark}>
              <LookIcon name="go-live" tone="white" />
              Go live
            </Link>
          </div>
        </section>

        {user?.is_new && (
          <section className={`${card} flex flex-wrap items-center gap-4 p-5`}>
            <AuthorAvatar author={user.author} />
            <div className="min-w-0 flex-1 basis-56">
              <h2 className="font-semibold">Set up your page</h2>
              <p className="mt-0.5 text-sm text-text-secondary">Add a photo and a few words, so people know who they follow.</p>
            </div>
            <Link href="/account" className={btnOutline}>
              Set up
            </Link>
          </section>
        )}

        {lives.length > 0 && (
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="flex items-center gap-2 text-xl font-semibold">
                <LookIcon name="stages" className="size-6" />
                On stage now
              </h2>
              <Link href="/live" className="text-sm font-medium text-brand-primary">
                All stages
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {lives.map((live) => (
                <Link
                  key={live.id}
                  href={`/live/${live.id}`}
                  className={`${card} min-w-55 p-4`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded bg-brand-primary px-2 py-0.5 text-xs font-semibold text-white">LIVE</span>
                    <span className="inline-flex items-center gap-1 text-text-secondary">
                      <LookIcon name="popular" className="size-4" />
                      {live.viewer_count} watching
                    </span>
                  </div>
                  <p className="mt-3 text-lg font-semibold leading-tight">{live.title}</p>
                  <AuthorName author={live.host} className="mt-1 text-sm text-text-secondary" />
                </Link>
              ))}
            </div>
          </section>
        )}

        <div role="group" aria-label="Which posts to show" className="flex gap-6 border-b border-border-default">
          {(["all", "following"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={tab === item}
              onClick={() => onTab(item)}
              className={cn(
                "-mb-px cursor-pointer border-b-2 pb-2.5 text-sm font-semibold transition-colors",
                tab === item
                  ? "border-brand-primary text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary",
              )}
            >
              {item === "all" ? "All posts" : "Following"}
            </button>
          ))}
        </div>

        {loading && <p className="text-sm text-text-secondary">Opening the lookbook…</p>}
        {error && <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">{error}</p>}
        {!loading && !error && posts.length === 0 && tab === "following" && (
          <p className="py-10 text-center text-sm text-text-secondary">
            {q ? "No matching posts from pages you follow." : "No posts here yet. Open a store or member page and follow it."}
          </p>
        )}
        {!loading && !error && posts.length === 0 && tab === "all" && (
          <div className="rounded-xl border border-dashed border-border-default bg-bg-subtle px-6 py-16 text-center">
            <p className="text-2xl font-semibold">The wall is quiet</p>
            <p className="mt-2 text-sm text-text-secondary">Be the first to pin a look, a film, or a note.</p>
            <Link href="/create" className={`${btnPrimary} mt-5`}>
              <LookIcon name="make" tone="white" />
              Make a post
            </Link>
          </div>
        )}

        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} onChange={(change) => updatePost(post.id, change)} />
          ))}
        </div>
      </div>

      <aside className="hidden space-y-4 lg:block">
        <div className={`${card} p-5`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-primary">Studio</p>
          <p className="mt-2 text-xl font-semibold">Make something for the wall</p>
          <p className="mt-2 text-sm leading-6 text-text-secondary">Text, photos, a short film, or a product pin.</p>
          <Link href="/create" className={`${btnPrimary} mt-4`}>
            <LookIcon name="fashion" tone="white" />
            Open studio
          </Link>
        </div>
        <div className={`${card} p-5`}>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-primary">
            <LookIcon name="makers" />
            Makers nearby
          </p>
          <ul className="mt-3 space-y-3">
            {makers.length === 0 && <li className="text-sm text-text-secondary">No makers on the wall yet.</li>}
            {makers.map((maker) => (
              <li key={maker.id}>
                <AuthorLink author={maker} note={maker.verified ? "Verified" : "Not verified"} />
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
