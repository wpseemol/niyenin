import type { PrismaClient } from "@prisma/client";
import { prisma } from "./prisma.js";

const CANDIDATE_LIMIT = 240;

export type FeedCandidate = {
  id: bigint;
  user_id: bigint;
  product_id: bigint | null;
  kind: string;
  like_count: number;
  comment_count: number;
  created_at: Date;
};

type Taste = {
  following: Set<string>;
  author: Map<string, number>;
  kind: Map<string, number>;
  product: Set<string>;
  seen: Map<string, { views: number; at: number }>;
};

type PostRef = {
  user_id: bigint;
  kind: string;
  product_id: bigint | null;
};

type CommunityPostViewRow = {
  post_id: bigint;
  view_count: number;
  last_viewed_at: Date;
  post: { user_id: bigint };
};

/** View reads used by the home feed. Declared here so the file stays typed if the editor client is stale. */
type CommunityPostViewStore = {
  upsert(args: {
    where: { user_id_post_id: { user_id: bigint; post_id: bigint } };
    create: { user_id: bigint; post_id: bigint; view_count: number };
    update: { view_count: { increment: number }; last_viewed_at: Date };
  }): Promise<unknown>;
  findMany(args: {
    where: { user_id: bigint };
    select: {
      post_id: true;
      view_count: true;
      last_viewed_at: true;
      post: { select: { user_id: true } };
    };
    take: number;
    orderBy: { last_viewed_at: "desc" };
  }): Promise<CommunityPostViewRow[]>;
};

function communityPostViews(client: PrismaClient): CommunityPostViewStore {
  return (client as PrismaClient & { communityPostView: CommunityPostViewStore }).communityPostView;
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Same seed always yields the same guest order, so the next page does not repeat posts. */
export function shuffleWithSeed<T>(items: T[], seed: number) {
  const rand = mulberry32(seed);
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

export function newFeedSeed() {
  return Math.floor(Math.random() * 1_000_000_000) + 1;
}

export async function recordCommunityPostView(userId: bigint, postId: bigint, authorId: bigint) {
  if (userId === authorId) return;
  await communityPostViews(prisma).upsert({
    where: { user_id_post_id: { user_id: userId, post_id: postId } },
    create: { user_id: userId, post_id: postId, view_count: 1 },
    update: { view_count: { increment: 1 }, last_viewed_at: new Date() },
  });
}

async function loadTaste(userId: bigint): Promise<Taste> {
  const [follows, likes, comments, views] = await Promise.all([
    prisma.communityFollow.findMany({
      where: { follower_id: userId },
      select: { following_id: true },
    }),
    prisma.communityReaction.findMany({
      where: { user_id: userId },
      select: { post: { select: { user_id: true, kind: true, product_id: true } } },
      take: 200,
      orderBy: { created_at: "desc" },
    }),
    prisma.communityComment.findMany({
      where: { user_id: userId, deleted_at: null },
      select: { post: { select: { user_id: true, kind: true, product_id: true } } },
      take: 120,
      orderBy: { created_at: "desc" },
    }),
    communityPostViews(prisma).findMany({
      where: { user_id: userId },
      select: { post_id: true, view_count: true, last_viewed_at: true, post: { select: { user_id: true } } },
      take: 200,
      orderBy: { last_viewed_at: "desc" },
    }),
  ]);

  const taste: Taste = {
    following: new Set(follows.map((row: { following_id: bigint }) => row.following_id.toString())),
    author: new Map(),
    kind: new Map(),
    product: new Set(),
    seen: new Map(),
  };

  const bump = (map: Map<string, number>, key: string, amount: number) => {
    map.set(key, (map.get(key) ?? 0) + amount);
  };

  for (const row of likes as Array<{ post: PostRef }>) {
    bump(taste.author, row.post.user_id.toString(), 3);
    bump(taste.kind, row.post.kind, 2);
    if (row.post.product_id) taste.product.add(row.post.product_id.toString());
  }
  for (const row of comments as Array<{ post: PostRef }>) {
    bump(taste.author, row.post.user_id.toString(), 4);
    bump(taste.kind, row.post.kind, 2);
    if (row.post.product_id) taste.product.add(row.post.product_id.toString());
  }
  for (const row of views as CommunityPostViewRow[]) {
    bump(taste.author, row.post.user_id.toString(), 1);
    taste.seen.set(row.post_id.toString(), { views: row.view_count, at: row.last_viewed_at.getTime() });
  }
  return taste;
}

function scorePost(post: FeedCandidate, userId: bigint, taste: Taste, now: number) {
  const hours = Math.max(0, (now - post.created_at.getTime()) / 36e5);
  const recency = Math.exp(-hours / 48) * 24;
  const popularity = Math.log1p(post.like_count) * 4 + Math.log1p(post.comment_count) * 5;
  const authorId = post.user_id.toString();
  const follow = taste.following.has(authorId) ? 36 : 0;
  const author = Math.min(28, (taste.author.get(authorId) ?? 0) * 3);
  const kind = Math.min(12, (taste.kind.get(post.kind) ?? 0) * 2);
  const product = post.product_id && taste.product.has(post.product_id.toString()) ? 10 : 0;
  const own = post.user_id === userId ? 8 : 0;
  const seen = taste.seen.get(post.id.toString());
  let seenPenalty = 0;
  if (seen) {
    const viewedHours = Math.max(0, (now - seen.at) / 36e5);
    seenPenalty = Math.min(30, seen.views * 6) + (viewedHours < 24 ? 12 : 0);
  }
  return recency + popularity + follow + author + kind + product + own - seenPenalty;
}

/** Rank a signed-in feed from follows, likes, comments, and views. */
export async function rankCommunityFeed(userId: bigint, posts: FeedCandidate[]) {
  const taste = await loadTaste(userId);
  const now = Date.now();
  return [...posts].sort((a, b) => {
    const delta = scorePost(b, userId, taste, now) - scorePost(a, userId, taste, now);
    if (delta !== 0) return delta;
    return Number(b.id - a.id);
  });
}

export { CANDIDATE_LIMIT };
