"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Heart, MessageCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { CommunityLive, CommunityPost } from "@/lib/types";
import { displayName, formatTaka, timeAgo } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";

export function LookbookHome() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  return <LookbookFeed key={q} q={q} />;
}

function LookbookFeed({ q }: { q: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [lives, setLives] = useState<CommunityLive[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const query = q ? `?q=${encodeURIComponent(q)}` : "";
    api<{ posts: CommunityPost[]; lives: CommunityLive[] }>(`v1/community/feed${query}`)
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
  }, [q]);

  const makers = useMemo(() => {
    const seen = new Map<string, CommunityPost["author"]>();
    for (const post of posts) seen.set(post.author.id, post.author);
    return [...seen.values()].slice(0, 8);
  }, [posts]);

  async function react(post: CommunityPost) {
    if (!user) {
      router.push("/login");
      return;
    }
    const data = await api<{ liked: boolean; like_count: number }>(`v1/community/posts/${post.id}/react`, {
      method: "POST",
    });
    setPosts((current) =>
      current.map((item) => (item.id === post.id ? { ...item, liked: data.liked, like_count: data.like_count } : item)),
    );
  }

  return (
    <div className="grid gap-6 pb-20 lg:grid-cols-[minmax(0,1fr)_280px] lg:pb-0">
      <div className="space-y-6">
        <section className="overflow-hidden rounded-[32px] bg-ink px-6 py-7 text-paper">
          <p className="text-[11px] uppercase tracking-[0.24em] text-paper/50">Not a timeline</p>
          <h1 className="mt-2 max-w-xl font-serif text-4xl leading-tight sm:text-5xl">
            Looks, films, and live stages from the market.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-paper/70">
            Share a note, a photo set, or a short film. Vendors and makers can open a stage and pin what they are showing.
          </p>
        </section>

        {lives.length > 0 && (
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="font-serif text-2xl">On stage now</h2>
              <Link href="/live" className="text-sm text-ink/50">
                All stages
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {lives.map((live) => (
                <Link
                  key={live.id}
                  href={`/live/${live.id}`}
                  className="min-w-[220px] rounded-[24px] bg-white p-4 shadow-sm ring-1 ring-ink/5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full bg-live px-2 py-0.5 font-medium text-white">LIVE</span>
                    <span className="text-ink/45">{live.viewer_count} watching</span>
                  </div>
                  <p className="mt-3 font-serif text-xl leading-tight">{live.title}</p>
                  <p className="mt-1 text-sm text-ink/55">{displayName(live.host)}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {loading && <p className="text-sm text-ink/50">Opening the lookbook…</p>}
        {error && <p className="rounded-2xl bg-live/10 px-4 py-3 text-sm text-live">{error}</p>}
        {!loading && posts.length === 0 && (
          <div className="rounded-[28px] border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
            <p className="font-serif text-2xl">The wall is quiet</p>
            <p className="mt-2 text-sm text-ink/55">Be the first to pin a look, a film, or a note.</p>
            <Link href="/create" className="mt-5 inline-flex rounded-full bg-ink px-5 py-2 text-sm text-paper">
              Make a post
            </Link>
          </div>
        )}

        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {posts.map((post) => (
            <article key={post.id} className="mb-4 break-inside-avoid overflow-hidden rounded-[26px] bg-white shadow-sm ring-1 ring-ink/5">
              <Link href={`/posts/${post.id}`} className="block">
                {post.media[0]?.kind === "video" ? (
                  <video src={post.media[0].url} className="max-h-[420px] w-full object-cover" muted playsInline />
                ) : post.media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.media[0].url} alt="" className="w-full object-cover" />
                ) : (
                  <div className="bg-clay px-5 py-8">
                    <p className="font-serif text-2xl leading-snug">{post.body || "A quiet note"}</p>
                  </div>
                )}
              </Link>
              <div className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{displayName(post.author)}</p>
                    <p className="text-xs text-ink/45">
                      {post.author.shop ? "Maker" : "Member"} · {timeAgo(post.created_at)}
                    </p>
                  </div>
                  {post.product && (
                    <span className="rounded-full bg-paper px-2 py-1 text-xs">{formatTaka(post.product.price)}</span>
                  )}
                </div>
                {post.media.length > 0 && post.body && <p className="text-sm leading-6 text-ink/75">{post.body}</p>}
                {post.product && (
                  <p className="text-xs text-ink/50">Pinned · {post.product.name}</p>
                )}
                <div className="flex items-center gap-3 text-sm text-ink/60">
                  <button type="button" onClick={() => void react(post)} className="inline-flex items-center gap-1">
                    <Heart className={`h-4 w-4 ${post.liked ? "fill-live text-live" : ""}`} />
                    {post.like_count}
                  </button>
                  <Link href={`/posts/${post.id}`} className="inline-flex items-center gap-1">
                    <MessageCircle className="h-4 w-4" />
                    {post.comment_count}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <aside className="hidden space-y-4 lg:block">
        <div className="rounded-[28px] bg-white p-5 ring-1 ring-ink/5">
          <p className="text-[11px] uppercase tracking-[0.2em] text-ink/40">Studio</p>
          <p className="mt-2 font-serif text-2xl">Make something for the wall</p>
          <p className="mt-2 text-sm leading-6 text-ink/60">Text, photos, a short film, or a product pin.</p>
          <Link href="/create" className="mt-4 inline-flex rounded-full bg-ink px-4 py-2 text-sm text-paper">
            Open studio
          </Link>
        </div>
        <div className="rounded-[28px] bg-white p-5 ring-1 ring-ink/5">
          <p className="text-[11px] uppercase tracking-[0.2em] text-ink/40">Makers nearby</p>
          <ul className="mt-3 space-y-3">
            {makers.length === 0 && <li className="text-sm text-ink/45">No makers on the wall yet.</li>}
            {makers.map((maker) => (
              <li key={maker.id} className="flex items-center justify-between text-sm">
                <span>{displayName(maker)}</span>
                <span className="text-xs text-ink/40">{maker.shop ? "Shop" : "Guest maker"}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
