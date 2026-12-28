"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import type { CommunityLive, CommunityPost } from "@/lib/types";
import { formatTaka, timeAgo } from "@/lib/utils";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { STOREFRONT_URL } from "@/lib/site";
import { btnDark, btnPrimary, card } from "@/lib/ui";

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

        {loading && <p className="text-sm text-text-secondary">Opening the lookbook…</p>}
        {error && <p className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">{error}</p>}
        {!loading && posts.length === 0 && (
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
            <article key={post.id} className={`${card} mb-4 break-inside-avoid overflow-hidden`}>
              <div className="flex items-center gap-3 p-4">
                <AuthorAvatar author={post.author} />
                <div className="min-w-0">
                  <AuthorName author={post.author} className="text-sm font-semibold" />
                  <p className="text-xs text-text-secondary">
                    {post.author.shop ? "Store" : "Member"} · {timeAgo(post.created_at)}
                  </p>
                </div>
              </div>
              {post.media.length > 0 && post.body && (
                <p className="px-4 pb-3 text-sm leading-6 text-text-primary">{post.body}</p>
              )}
              <Link href={`/posts/${post.id}`} aria-label="Open this post" className="block">
                {post.media[0]?.kind === "video" ? (
                  <video src={post.media[0].url} className="max-h-105 w-full object-cover" muted playsInline />
                ) : post.media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.media[0].url}
                    alt={post.product?.name ?? ""}
                    width={post.media[0].width ?? undefined}
                    height={post.media[0].height ?? undefined}
                    loading="lazy"
                    className="h-auto w-full"
                  />
                ) : (
                  <div className="bg-brand-tint px-5 py-8">
                    <p className="text-2xl font-semibold leading-snug">{post.body || "A quiet note"}</p>
                  </div>
                )}
              </Link>
              <div className="space-y-3 p-4">
                {post.product && (
                  <a
                    href={`${STOREFRONT_URL}/shop/${post.product.slug}`}
                    className="flex items-center justify-between gap-3 rounded border border-border-default bg-bg-subtle px-3 py-2 text-xs transition-colors hover:border-brand-primary"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <LookIcon name="pinned-product" />
                      <span className="line-clamp-2">{post.product.name}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-brand-hover dark:text-brand-deep">
                      {formatTaka(post.product.price)}
                    </span>
                  </a>
                )}
                <div className="flex items-center gap-3 text-sm text-text-secondary">
                  <button
                    type="button"
                    onClick={() => void react(post)}
                    aria-pressed={post.liked}
                    aria-label={`Like, ${post.like_count}`}
                    className={`-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1 transition-colors ${
                      post.liked ? "bg-brand-primary font-semibold text-white" : "hover:text-brand-primary"
                    }`}
                  >
                    <LookIcon name="like" tone={post.liked ? "white" : "theme"} />
                    {post.like_count}
                  </button>
                  <Link
                    href={`/posts/${post.id}`}
                    aria-label={`Notes, ${post.comment_count}`}
                    className="inline-flex items-center gap-1 hover:text-brand-primary"
                  >
                    <LookIcon name="comment" />
                    {post.comment_count}
                  </Link>
                </div>
              </div>
            </article>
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
              <li key={maker.id} className="flex items-center gap-2 text-sm">
                <AuthorAvatar author={maker} className="size-8" />
                <AuthorName author={maker} />
                <span className="ml-auto shrink-0 text-xs text-text-secondary">{maker.shop ? "Shop" : "Guest maker"}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
