import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";
import { slugify } from "./slug.js";
import { mediaPublicUrl, toPublicMedia } from "./user.js";

export const communityAuthorInclude = {
  avatar: true,
  vendorProfile: { select: { id: true, shop_name: true, slug: true, status: true, logo: true } },
} as const;

/** Roles whose own store is an official Niyenin store, shown with the verified badge. */
const OFFICIAL_SHOP_ROLES: readonly string[] = ["super_admin", "admin"];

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
} satisfies Prisma.CommunityPostInclude;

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

type AuthorRow = Prisma.UserGetPayload<{ include: typeof communityAuthorInclude }>;
type PostRow = Prisma.CommunityPostGetPayload<{ include: typeof communityPostInclude }>;
type LiveRow = Prisma.CommunityLiveGetPayload<{ include: typeof communityLiveInclude }>;

export function toCommunityAuthor(user: AuthorRow) {
  const shop =
    user.vendorProfile && user.vendorProfile.status === "active"
      ? {
          id: user.vendorProfile.id.toString(),
          shop_name: user.vendorProfile.shop_name,
          slug: user.vendorProfile.slug,
          logo: user.vendorProfile.logo ? mediaPublicUrl(user.vendorProfile.logo) : null,
          verified: OFFICIAL_SHOP_ROLES.includes(user.role),
        }
      : null;
  return {
    id: user.id.toString(),
    first_name: user.first_name,
    last_name: user.last_name,
    username: user.username,
    role: user.role,
    avatar_preset: user.avatar_preset,
    avatar: toPublicMedia(user.avatar),
    shop,
  };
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

export function toCommunityPost(row: PostRow, liked = false) {
  return {
    id: row.id.toString(),
    slug: row.slug,
    body: row.body,
    kind: row.kind,
    like_count: row.like_count,
    comment_count: row.comment_count,
    liked,
    created_at: row.created_at,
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
