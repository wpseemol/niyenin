"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import type { CommunityLive, CommunityPost } from "@/lib/types";
import type { PostChange } from "@/components/lookbook/PostActions";
import { PostCard } from "@/components/lookbook/PostCard";
import { LiveStageCard } from "@/components/live/LiveStageCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorLink } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { btnDark, btnOutline, btnPrimary, card } from "@/lib/ui";

const GUEST_SEED_KEY = "niyenin-lookbook-feed-seed";

function guestFeedSeed() {
  const saved = sessionStorage.getItem(GUEST_SEED_KEY);
  if (saved && /^\d{1,10}$/.test(saved)) return saved;
  const seed = String(Math.floor(Math.random() * 1_000_000_000) + 1);
  sessionStorage.setItem(GUEST_SEED_KEY, seed);
  return seed;
}

type FeedPage = {
  posts: CommunityPost[];
  lives: CommunityLive[];
  next_cursor: string | null;
  seed?: number;
};

export function LookbookHome() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const { user, loading } = useAuth();
  if (loading) return <p className="text-sm text-text-secondary">Opening the lookbook…</p>;
  return <LookbookFeed key={`${q}:${user?.id ?? "guest"}`} q={q} signedIn={Boolean(user)} />;
}

function LookbookFeed({ q, signedIn }: { q: string; signedIn: boolean }) {
  const { user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [lives, setLives] = useState<CommunityLive[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  function feedParams(nextCursor?: string | null) {
    const params = new URLSearchParams({ ...(q ? { q } : {}) });
    if (!signedIn && !q) params.set("seed", guestFeedSeed());
    if (nextCursor) params.set("cursor", nextCursor);
    return params;
  }

  useEffect(() => {
    let cancelled = false;
    api<FeedPage>(`v1/community/feed?${feedParams()}`)
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setLives(data.lives);
        setCursor(data.next_cursor);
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
    // The first page is tied to this mount: search, login, and guest seed are in the key / session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, signedIn]);

  useEffect(() => {
    const node = moreRef.current;
    if (!node || !cursor || loading || loadingMore) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setLoadingMore(true);
      api<FeedPage>(`v1/community/feed?${feedParams(cursor)}`)
        .then((data) => {
          setPosts((current) => {
            const seen = new Set(current.map((post) => post.id));
            return [...current, ...data.posts.filter((post) => !seen.has(post.id))];
          });
          setCursor(data.next_cursor);
        })
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoadingMore(false));
    });
    observer.observe(node);
    return () => observer.disconnect();
    // feedParams reads the current search and guest seed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, loading, loadingMore]);

  const makers = useMemo(() => {
    const seen = new Map<string, CommunityPost["author"]>();
    for (const post of posts) seen.set(post.author.id, post.author);
    return [...seen.values()].slice(0, 8);
  }, [posts]);

  function updatePost(id: string, change: PostChange) {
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
                <LiveStageCard key={live.id} live={live} compact />
              ))}
            </div>
          </section>
        )}

        {loading && <p className="text-sm text-text-secondary">Opening the lookbook…</p>}
        {error && <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">{error}</p>}
        {!loading && !error && posts.length === 0 && (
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
        {cursor && <div ref={moreRef} className="h-8" aria-hidden />}
        {loadingMore && <p className="text-sm text-text-secondary">Loading more looks…</p>}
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
