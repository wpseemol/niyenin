"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CalendarDays, MapPin, Pencil, Store } from "lucide-react";
import { filledProfileLinks, whatsappHref } from "@/lib/profileLinks";
import { api } from "@/lib/api";
import type { CommunityPerson, CommunityPost } from "@/lib/types";
import type { LikeChange } from "@/components/lookbook/PostActions";
import { FollowButton, PageBell } from "@/components/lookbook/FollowButton";
import { PostCard } from "@/components/lookbook/PostCard";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthorAvatar, AuthorName } from "@/components/ui/author";
import { STOREFRONT_URL } from "@/lib/site";
import { btnOutline, btnPrimary, card } from "@/lib/ui";

type PersonResponse = { person: CommunityPerson; posts: CommunityPost[]; next_cursor: string | null };

const joined = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });

export default function PersonPage() {
  const { slug: key } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [data, setData] = useState<PersonResponse | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [more, setMore] = useState<"idle" | "loading" | "failed">("idle");
  // "Following" and likes depend on who is signed in.
  const viewer = user?.id;

  useEffect(() => {
    let cancelled = false;
    api<PersonResponse>(`v1/community/people/${encodeURIComponent(key)}`)
      .then((response) => {
        if (cancelled) return;
        setData(response);
        setError(null);
        if (response.person.page !== key) router.replace(`/people/${response.person.page}`, { scroll: false });
      })
      .catch((err: Error) => {
        if (!cancelled) setError({ key, message: err.message });
      });
    return () => {
      cancelled = true;
    };
  }, [key, router, viewer]);

  // The id at the end of the address is what counts; the name can change.
  const current = data && data.person.id === key.split("-").pop() ? data : null;

  if (!current) {
    if (error?.key !== key) return <p className="text-sm text-text-secondary">Opening this page…</p>;
    return (
      <div className={`${card} mx-auto max-w-lg px-6 py-14 text-center`}>
        <h1 className="text-xl font-semibold">We could not open this page</h1>
        <p className="mt-2 text-sm text-text-secondary">{error.message}</p>
        <Link href="/" className={`${btnPrimary} mt-5`}>
          Back to the lookbook
        </Link>
      </div>
    );
  }

  const { person, posts, next_cursor: cursor } = current;
  const isMe = user?.id === person.id;
  const stats = [
    { label: person.post_count === 1 ? "post" : "posts", value: person.post_count },
    { label: person.follower_count === 1 ? "follower" : "followers", value: person.follower_count },
    { label: "following", value: person.following_count },
  ];

  function updatePost(id: string, change: LikeChange) {
    setData((now) => now && { ...now, posts: now.posts.map((post) => (post.id === id ? { ...post, ...change } : post)) });
  }

  async function loadMore() {
    setMore("loading");
    try {
      const next = await api<PersonResponse>(`v1/community/people/${person.id}?cursor=${cursor}`);
      setData((now) =>
        now && now.person.id === next.person.id
          ? { ...now, posts: [...now.posts, ...next.posts], next_cursor: next.next_cursor }
          : now,
      );
      setMore("idle");
    } catch {
      setMore("failed");
    }
  }

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <section className={`${card} p-5 sm:p-7`}>
        <div className="flex flex-wrap items-start gap-5">
          <AuthorAvatar author={person} className="size-20 text-3xl sm:size-24" />
          <div className="min-w-0 flex-1 basis-60">
            <h1 className="flex text-2xl font-semibold leading-tight">
              <AuthorName author={person} />
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              {person.shop
                ? "Verified store"
                : person.role === "vendor"
                  ? "Verified vendor"
                  : person.role === "super_admin" || person.role === "admin" || person.role === "moderator"
                    ? "Verified staff"
                    : person.verified
                      ? "Verified buyer"
                      : "Member"}
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-secondary">
              {stats.map((stat) => (
                <li key={stat.label}>
                  <strong className="font-semibold tabular-nums text-text-primary">{stat.value.toLocaleString("en")}</strong>{" "}
                  {stat.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {person.live && (
              <Link
                href={`/live/${person.live.id}`}
                aria-label={`Live now: ${person.live.title}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
              >
                <span aria-hidden className="size-2 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
                Live now
              </Link>
            )}
            {isMe ? (
              <Link href="/account" className={`${btnOutline} rounded-full px-4`}>
                <Pencil aria-hidden className="size-4" />
                Edit page
              </Link>
            ) : (
              <>
                <FollowButton
                  author={person}
                  following={person.following}
                  onChange={(change) => setData((now) => now && { ...now, person: { ...now.person, ...change } })}
                />
                {person.following && (
                  <PageBell
                    author={person}
                    notify={person.notify}
                    onChange={(notify) => setData((now) => now && { ...now, person: { ...now.person, notify } })}
                  />
                )}
              </>
            )}
          </div>
        </div>
        {person.bio && <p className="mt-5 max-w-2xl whitespace-pre-line break-words text-[15px] leading-relaxed">{person.bio}</p>}
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text-secondary">
          {person.city && (
            <li className="inline-flex items-center gap-1.5">
              <MapPin aria-hidden className="size-4" />
              {person.city}
            </li>
          )}
          <li className="inline-flex items-center gap-1.5">
            <CalendarDays aria-hidden className="size-4" />
            Joined {joined.format(new Date(person.joined_at))}
          </li>
          {person.shop && (
            <li>
              <a
                href={`${STOREFRONT_URL}/stores/${person.shop.slug}`}
                className="inline-flex items-center gap-1.5 font-semibold text-brand-hover hover:underline dark:text-brand-deep"
              >
                <Store aria-hidden className="size-4" />
                Visit the store
              </a>
            </li>
          )}
          {person.whatsapp && (
            <li>
              <a
                href={whatsappHref(person.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-hover hover:underline dark:text-brand-deep"
              >
                WhatsApp {person.whatsapp}
              </a>
            </li>
          )}
          {filledProfileLinks(person).map((field) => (
            <li key={field.key}>
              <a
                href={person[field.key] ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-hover hover:underline dark:text-brand-deep"
              >
                {field.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="posts-title">
        <h2 id="posts-title" className="mb-4 text-lg font-semibold">
          Posts
        </h2>
        {posts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-default px-6 py-12 text-center">
            <p className="text-sm text-text-secondary">{isMe ? "You have not posted yet." : "No posts yet."}</p>
            {isMe && (
              <Link href="/create" className={`${btnPrimary} mt-4`}>
                Make a post
              </Link>
            )}
          </div>
        ) : (
          <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} onChange={(change) => updatePost(post.id, change)} />
            ))}
          </div>
        )}
        {cursor && (
          <div className="mt-2 text-center">
            <button type="button" disabled={more === "loading"} onClick={() => void loadMore()} className={btnOutline}>
              {more === "loading" ? "Loading…" : more === "failed" ? "Could not load. Try again" : "Show more"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
