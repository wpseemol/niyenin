import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";
import { slugify } from "./slug.js";
import { mediaPublicUrl, toPublicMedia, toPublicUser } from "./user.js";

export const communityAuthorInclude = {
  avatar: true,
  vendorProfile: { select: { id: true, shop_name: true, slug: true, status: true, deleted_at: true, logo: true } },
  /** One real purchase, by the same rule as product reviews. Earns a shopper the verified badge. */
  orders: { where: { status: "delivered", payment_status: "paid" }, select: { id: true }, take: 1 },
} as const satisfies Prisma.UserInclude;

export const communityCommentInclude = {
  author: { include: communityAuthorInclude },
} as const satisfies Prisma.CommunityCommentInclude;

export const communityPostInclude = {
  author: { include: communityAuthorInclude },
  product: {
    include: {
      thumbnail: true,
      vendor: { select: { shop_name: true, slug: true } },
    },
  },
  media: {
    include: { media: true },
    orderBy: { sort_order: "asc" as const },
  },
  live: { select: { id: true, ended_at: true, started_at: true } },
} satisfies Prisma.CommunityPostInclude;

const LIVE_REPLAY_FRESH_MS = 10 * 60 * 1000;

type Viewer = { userId: bigint; role: string } | undefined;

/** Home, search, and other people's pages. The author still sees their own unpublished posts. */
export function communityPostListWhere(viewer: Viewer, ownerId?: bigint): Prisma.CommunityPostWhereInput {
  const own = Boolean(viewer && ownerId && viewer.userId === ownerId);
  return {
    deleted_at: null,
    ...(own ? {} : { published: true }),
    OR: [
      { audience: "public" },
      ...(viewer ? [{ user_id: viewer.userId }] : []),
      ...(viewer
        ? [{ audience: "followers" as const, author: { communityFollowers: { some: { follower_id: viewer.userId } } } }]
        : []),
    ],
  };
}

export async function canSeeCommunityPost(
  post: { user_id: bigint; published: boolean; audience: "public" | "followers"; deleted_at?: Date | null },
  viewerId?: bigint,
) {
  if (post.deleted_at) return false;
  if (viewerId && viewerId === post.user_id) return true;
  if (!post.published) return false;
  if (post.audience === "public") return true;
  if (!viewerId) return false;
  const follow = await prisma.communityFollow.findUnique({
    where: { follower_id_following_id: { follower_id: viewerId, following_id: post.user_id } },
    select: { follower_id: true },
  });
  return Boolean(follow);
}

/** Ended stages with a saved post follow that post. A deleted post hides the replay for everyone. */
export async function canSeeCommunityLiveReplay(liveId: bigint, status: string, viewerId?: bigint) {
  if (status !== "ended") return true;
  const post = await prisma.communityPost.findUnique({
    where: { live_id: liveId },
    select: { user_id: true, published: true, audience: true, deleted_at: true },
  });
  if (!post) return true;
  if (post.deleted_at) return false;
  return canSeeCommunityPost(post, viewerId);
}

/** Stages list: ended lives with no post, plus replays the viewer can see. The host still sees an unpublished replay. */
export function communityReplayListWhere(viewer: Viewer): Prisma.CommunityLiveWhereInput {
  return {
    status: "ended",
    OR: [
      { post: { is: null } },
      { post: communityPostListWhere(viewer) },
      ...(viewer ? [{ host_id: viewer.userId, post: { deleted_at: null } }] : []),
    ],
  };
}

export const communityLiveInclude = {
  host: { include: communityAuthorInclude },
  vendor: { select: { id: true, shop_name: true, slug: true } },
  featured_product: { include: { thumbnail: true, vendor: { select: { shop_name: true, slug: true } } } },
  products: {
    include: {
      product: { include: { thumbnail: true, vendor: { select: { shop_name: true, slug: true } } } },
    },
    orderBy: { sort_order: "asc" as const },
  },
} satisfies Prisma.CommunityLiveInclude;

const STAFF_ROLES = new Set(["super_admin", "admin", "moderator"]);

type AuthorRow = Prisma.UserGetPayload<{ include: typeof communityAuthorInclude }>;
type PostRow = Prisma.CommunityPostGetPayload<{ include: typeof communityPostInclude }>;
type LiveRow = Prisma.CommunityLiveGetPayload<{ include: typeof communityLiveInclude }>;
type CommentRow = Prisma.CommunityCommentGetPayload<{ include: typeof communityCommentInclude }>;

export function toCommunityAuthor(user: AuthorRow) {
  const shop =
    user.vendorProfile && user.vendorProfile.status === "active" && !user.vendorProfile.deleted_at
      ? {
          id: user.vendorProfile.id.toString(),
          shop_name: user.vendorProfile.shop_name,
          slug: user.vendorProfile.slug,
          logo: user.vendorProfile.logo ? mediaPublicUrl(user.vendorProfile.logo) : null,
        }
      : null;
  const id = user.id.toString();
  const name = slugify(shop?.shop_name ?? `${user.first_name} ${user.last_name}`).slice(0, 60);
  return {
    id,
    /** Address of the user's page, `/people/<page>`. Only the id at the end is read. */
    page: name ? `${name}-${id}` : id,
    /** Staff are verified. Everyone else needs a delivered and paid product order. */
    verified: STAFF_ROLES.has(user.role) || user.orders.length > 0,
    first_name: user.first_name,
    last_name: user.last_name,
    username: user.username,
    role: user.role,
    avatar_preset: user.avatar_preset,
    avatar: toPublicMedia(user.avatar),
    shop,
  };
}

/** Includes for the signed-in user's own account (`toCommunityMe`). */
export const communityMeInclude = { ...communityAuthorInclude, communityProfile: true } as const;

type MeRow = Prisma.UserGetPayload<{ include: typeof communityMeInclude }>;

/** The signed-in user's own account. Has private fields, so never return it for someone else. */
export function toCommunityMe(user: MeRow) {
  return {
    ...toPublicUser(user),
    author: toCommunityAuthor(user),
    bio: user.communityProfile?.bio ?? null,
    city: user.communityProfile?.city ?? null,
    ...communityProfileLinks(user.communityProfile),
    /** Has not set up the community page yet. */
    is_new: !user.communityProfile,
  };
}

/** Contact links shown on a public page and on the owner's account. */
export function communityProfileLinks(profile: {
  whatsapp: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  tiktok: string | null;
  x: string | null;
  website: string | null;
} | null) {
  return {
    whatsapp: profile?.whatsapp ?? null,
    facebook: profile?.facebook ?? null,
    instagram: profile?.instagram ?? null,
    youtube: profile?.youtube ?? null,
    tiktok: profile?.tiktok ?? null,
    x: profile?.x ?? null,
    website: profile?.website ?? null,
  };
}

/**
 * A user's public page. Customers who never used the community have none, so the
 * addresses cannot be used to list the shop's customers.
 */
export async function findCommunityPerson(key: string) {
  const id = /^(?:[a-z0-9-]*-)?(\d{1,19})$/.exec(key)?.[1];
  if (!id) return null;
  return prisma.user.findFirst({
    where: {
      id: BigInt(id),
      deleted_at: null,
      status: "active",
      OR: [
        { communityProfile: { isNot: null } },
        { vendorProfile: { status: "active", deleted_at: null } },
        { communityPosts: { some: { deleted_at: null } } },
        { communityComments: { some: { deleted_at: null } } },
        { communityLives: { some: {} } },
      ],
    },
    include: communityMeInclude,
  });
}

/** The signed-in user's follow of a page, and whether its bell is on. */
export async function followState(followerId: bigint | undefined, followingId: bigint) {
  if (!followerId || followerId === followingId) return { following: false, notify: false };
  const row = await prisma.communityFollow.findUnique({
    where: { follower_id_following_id: { follower_id: followerId, following_id: followingId } },
    select: { notify: true },
  });
  return { following: Boolean(row), notify: row?.notify ?? false };
}

function toPinnedProduct(
  product: PostRow["product"] | LiveRow["featured_product"],
) {
  if (!product || product.deleted_at) return null;
  return {
    id: product.id.toString(),
    name: product.name,
    slug: product.slug,
    price: product.price.toString(),
    compare_at_price: product.compare_at_price?.toString() ?? null,
    thumbnail: product.thumbnail ? mediaPublicUrl(product.thumbnail) : null,
    shop_name: product.vendor?.shop_name ?? null,
    shop_slug: product.vendor?.slug ?? null,
  };
}

/** Slug base from the post text, else the pinned product (e.g. for Bangla text), else `post`. */
function postSlugBase(body: string, productSlug?: string | null) {
  const text = slugify(body);
  const short = text.length > 60 ? text.slice(0, 61).replace(/-[^-]*$/, "").slice(0, 60) : text;
  const base = short || productSlug?.slice(0, 60) || "post";
  // Only digits would read as an id in `/posts/:id`.
  return /^\d+$/.test(base) ? `post-${base}` : base;
}

/** Creates a post with its public slug. A taken slug gets a short random ending. */
export async function createCommunityPost(data: Omit<Prisma.CommunityPostUncheckedCreateInput, "slug">) {
  const product = data.product_id
    ? await prisma.product.findUnique({ where: { id: data.product_id }, select: { slug: true } })
    : null;
  const base = postSlugBase(data.body, product?.slug);
  for (let attempt = 0; ; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${randomBytes(3).toString("hex")}`;
    try {
      return await prisma.communityPost.create({ data: { ...data, slug }, include: communityPostInclude });
    } catch (error) {
      const taken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
      if (!taken || attempt >= 5) throw error;
    }
  }
}

export type CommunityCommentJson = {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: Date;
  updated_at: Date;
  author: ReturnType<typeof toCommunityAuthor>;
  replies: CommunityCommentJson[];
};

export function toCommunityComment(row: CommentRow): CommunityCommentJson {
  return {
    id: row.id.toString(),
    parent_id: row.parent_id ? row.parent_id.toString() : null,
    body: row.body,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author: toCommunityAuthor(row.author),
    replies: [],
  };
}

/** Root comments with their replies, oldest first. Replies whose parent is gone stay hidden. */
export function nestCommunityComments(rows: CommentRow[]) {
  const nodes = rows.map(toCommunityComment);
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const roots: typeof nodes = [];
  for (const item of nodes) {
    if (!item.parent_id) {
      roots.push(item);
      continue;
    }
    const parent = byId.get(item.parent_id);
    if (parent && !parent.parent_id) parent.replies.push(item);
  }
  return roots;
}

export async function listCommunityPostComments(postId: bigint, limit = 400) {
  const rows = await prisma.communityComment.findMany({
    where: { post_id: postId, deleted_at: null },
    include: communityCommentInclude,
    orderBy: { id: "asc" },
    take: limit,
  });
  return nestCommunityComments(rows);
}

/** Turns an ended stage recording into a video post, once. A deleted replay is not created again. */
export async function publishLiveReplay(liveId: bigint) {
  const live = await prisma.communityLive.findUnique({
    where: { id: liveId },
    select: { id: true, host_id: true, title: true, status: true, featured_product_id: true },
  });
  if (!live || live.status !== "ended") return null;
  const existing = await prisma.communityPost.findFirst({ where: { live_id: liveId } });
  if (existing) return existing.deleted_at ? null : existing;
  const media = await prisma.media.findFirst({
    where: { mediable_type: "CommunityLive", mediable_id: liveId },
    orderBy: { id: "desc" },
  });
  if (!media) return null;
  const taken = await prisma.communityPostMedia.findUnique({ where: { media_id: media.id }, select: { id: true } });
  if (taken) return null;
  const created = await createCommunityPost({
    user_id: live.host_id,
    product_id: live.featured_product_id,
    body: live.title,
    kind: "video",
    live_id: live.id,
    audience: "public",
    published: true,
  });
  await prisma.communityPostMedia.create({
    data: { post_id: created.id, media_id: media.id, kind: "video", sort_order: 0 },
  });
  return created;
}

/** Older ended stages that already have a recording, so they show on the host page. */
export async function backfillLiveReplayPosts() {
  const lives = await prisma.communityLive.findMany({
    where: { status: "ended", post: { is: null } },
    select: { id: true },
    orderBy: { id: "desc" },
    take: 40,
  });
  for (const live of lives) {
    await publishLiveReplay(live.id).catch(() => undefined);
  }
}

export function toCommunityPost(row: PostRow, liked = false) {
  const endedAt = row.live?.ended_at ?? null;
  const liveFresh = Boolean(endedAt && Date.now() - endedAt.getTime() < LIVE_REPLAY_FRESH_MS);
  return {
    id: row.id.toString(),
    slug: row.slug,
    body: row.body,
    kind: row.kind,
    audience: row.audience,
    published: row.published,
    like_count: row.like_count,
    comment_count: row.comment_count,
    liked,
    created_at: row.created_at,
    live: row.live
      ? { id: row.live.id.toString(), ended_at: row.live.ended_at, fresh: liveFresh }
      : null,
    author: toCommunityAuthor(row.author),
    product: toPinnedProduct(row.product),
    media: row.media.map((item) => ({
      id: item.id.toString(),
      kind: item.kind,
      sort_order: item.sort_order,
      url: mediaPublicUrl(item.media),
      mime_type: item.media.mime_type,
      width: (item.media.dimensions as { width?: number } | null)?.width ?? null,
      height: (item.media.dimensions as { height?: number } | null)?.height ?? null,
    })),
  };
}

/**
 * Stages end only when the host ends them, so "live now" badges skip one left open for over 12 hours.
 */
export function openLiveWhere() {
  return { status: "live" as const, started_at: { gte: new Date(Date.now() - 12 * 60 * 60 * 1000) } };
}

export function toCommunityLive(row: LiveRow) {
  return {
    id: row.id.toString(),
    title: row.title,
    status: row.status,
    playback_url: row.playback_url,
    viewer_count: row.viewer_count,
    started_at: row.started_at,
    ended_at: row.ended_at,
    host: toCommunityAuthor(row.host),
    vendor: row.vendor
      ? {
          id: row.vendor.id.toString(),
          shop_name: row.vendor.shop_name,
          slug: row.vendor.slug,
        }
      : null,
    featured_product: toPinnedProduct(row.featured_product),
    products: row.products
      .map((item) => toPinnedProduct(item.product))
      .filter((item): item is NonNullable<typeof item> => Boolean(item)),
  };
}

export async function likedPostIds(userId: bigint | undefined, postIds: bigint[]) {
  if (!userId || postIds.length === 0) return new Set<string>();
  const rows = await prisma.communityReaction.findMany({
    where: { user_id: userId, post_id: { in: postIds } },
    select: { post_id: true },
  });
  return new Set(rows.map((row) => row.post_id.toString()));
}

export async function refreshPostKind(postId: bigint) {
  const media = await prisma.communityPostMedia.findMany({
    where: { post_id: postId },
    select: { kind: true },
  });
  const hasImage = media.some((item) => item.kind === "image");
  const hasVideo = media.some((item) => item.kind === "video");
  const kind = hasImage && hasVideo ? "mixed" : hasVideo ? "video" : hasImage ? "image" : "text";
  await prisma.communityPost.update({ where: { id: postId }, data: { kind } });
}

export async function vendorIdForHost(userId: bigint) {
  const vendor = await prisma.vendor.findFirst({
    where: { user_id: userId, deleted_at: null, status: "active" },
    select: { id: true },
  });
  if (vendor) return vendor.id;
  const member = await prisma.vendorMember.findFirst({
    where: { user_id: userId, vendor: { deleted_at: null, status: "active" } },
    select: { vendor_id: true },
  });
  return member?.vendor_id ?? null;
}
