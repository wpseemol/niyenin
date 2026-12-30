"use client";

import Link from "next/link";
import type { CommunityPost } from "@/lib/types";
import { formatTaka, timeAgo } from "@/lib/utils";
import { CommentButton, LikeButton, type PostChange } from "@/components/lookbook/PostActions";
import { AuthorLink } from "@/components/ui/author";
import { LookIcon } from "@/components/ui/look-icon";
import { STOREFRONT_URL } from "@/lib/site";
import { card } from "@/lib/ui";
import { usePostView } from "@/hooks/usePostView";

/** One post in a feed. Place it inside CSS columns. */
export function PostCard({ post, onChange }: { post: CommunityPost; onChange: (change: PostChange) => void }) {
  const viewRef = usePostView(post.id);
  return (
    <article ref={viewRef} className={`${card} mb-4 break-inside-avoid overflow-hidden`}>
      <div className="flex p-4">
        <AuthorLink
          author={post.author}
          note={`${post.author.verified ? "Verified" : "Not verified"} · ${timeAgo(post.created_at)}`}
        />
      </div>
      {(post.live || post.audience === "followers" || post.published === false) && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-3">
          {post.live && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                post.live.fresh ? "bg-red-600 text-white" : "bg-bg-subtle text-text-secondary"
              }`}
            >
              {post.live.fresh ? "Live" : "Replay"}
            </span>
          )}
          {post.audience === "followers" && (
            <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
              Followers
            </span>
          )}
          {post.published === false && (
            <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-text-secondary">
              Unpublished
            </span>
          )}
        </div>
      )}
      {post.media.length > 0 && post.body && (
        <p className="px-4 pb-3 text-sm leading-6 text-text-primary">{post.body}</p>
      )}
      <Link href={`/posts/${post.slug}`} aria-label="Open this post" className="block">
        {post.media[0]?.kind === "video" ? (
          <span className="relative block bg-black">
            <video
              src={`${post.media[0].url}#t=0.1`}
              className="max-h-105 w-full object-cover"
              muted
              playsInline
              preload="metadata"
            />
            <span className="absolute inset-0 m-auto grid size-12 place-items-center rounded-full bg-black/55 text-white">
              <svg viewBox="0 0 24 24" aria-hidden className="ml-0.5 size-6">
                <path fill="currentColor" d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
          </span>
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
        <div className="-mx-2 flex items-center gap-1">
          <LikeButton post={post} onChange={onChange} />
          <CommentButton post={post} onChange={onChange} />
        </div>
      </div>
    </article>
  );
}
