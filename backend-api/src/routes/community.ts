import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth, optionalAuth } from "../middleware/auth.js";
import { requireCsrf } from "../middleware/csrf.js";
import { validateBody } from "../middleware/validate.js";
import { avatarUpload, communityLiveRecordingUpload, communityMediaUpload, uploadBytes } from "../middleware/upload.js";
import { uploadAvatar } from "../controllers/customerAuthController.js";
import { AVATAR_MAX_BYTES } from "../lib/avatarImage.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { parseBigIntId } from "../utils/ids.js";
import { rateLimit, loginIpLimiter, communityLoginAccountLimiter } from "../lib/rateLimit.js";
import { createUserSession, handleLogout, rotateUserSession } from "../lib/userSession.js";
import { verifyPassword, verifyPasswordDummy } from "../lib/password.js";
import { requireCaptchaIfEnabled } from "../lib/recaptcha.js";
import { decryptSecret } from "../lib/secretBox.js";
import { isTwoFactorEnabled, verifyTotpCode } from "../lib/totp.js";
import { toPublicUser, userWithAvatarInclude } from "../lib/user.js";
import { currentMediaDisk } from "../config/storage.config.js";
import { deleteMediaFile } from "../lib/storage/files.js";
import {
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_IMAGE_MAX_FILES,
  COMMUNITY_IMAGE_RELATIVE,
  COMMUNITY_MEDIA_RELATIVE,
  COMMUNITY_LIVE_RECORDING_MAX_BYTES,
  COMMUNITY_VIDEO_MAX_BYTES,
  communityImageBaseName,
  finalizeCommunityImage,
  finalizeCommunityVideo,
  sanitizeOriginalName,
} from "../lib/communityMedia.js";
import {
  communityAuthorInclude,
  communityCommentInclude,
  communityLiveInclude,
  communityMeInclude,
  communityProfileLinks,
  communityPostInclude,
  communityPostListWhere,
  canSeeCommunityPost,
  canSeeCommunityLiveReplay,
  communityReplayListWhere,
  backfillLiveReplayPosts,
  createCommunityPost,
  findCommunityPerson,
  followState,
  likedPostIds,
  listCommunityPostComments,
  openLiveWhere,
  publishLiveReplay,
  refreshPostKind,
  toCommunityAuthor,
  toCommunityComment,
  toCommunityLive,
  toCommunityMe,
  toCommunityPost,
  vendorIdForHost,
} from "../lib/community.js";
import {
  CANDIDATE_LIMIT,
  newFeedSeed,
  rankCommunityFeed,
  recordCommunityPostView,
  shuffleWithSeed,
} from "../lib/communityFeed.js";
import {
  communityCommentListQuerySchema,
  communityCommentSchema,
  communityPostCommentSchema,
  communityCreatePostSchema,
  communityUpdatePostSchema,
  communityFeedQuerySchema,
  communityFollowNotifySchema,
  communityLiveChatQuerySchema,
  communityLiveFeatureSchema,
  communityLiveStartSchema,
  communityLoginSchema,
  communityPersonQuerySchema,
  communityProductSearchSchema,
  communityProfileSchema,
  communityRefreshSchema,
} from "../validators/community.js";
import {
  listCommunityNotifications,
  notifyCommunityFollowers,
  notifyCommunityUser,
} from "../lib/communityNotifications.js";
import { COMMUNITY_WS_PATH, signCommunityTicket } from "../lib/communitySocket.js";
import { verifyRefreshToken } from "../lib/token.js";
import { mediaPublicUrl } from "../lib/user.js";

export const communityRouter = Router();

const postLimiter = rateLimit({
  name: "COMMUNITY_POST",
  max: 20,
  windowMs: 60 * 60 * 1000,
  message: "Too many posts. Please try again later.",
});
const commentLimiter = rateLimit({
  name: "COMMUNITY_COMMENT",
  max: 60,
  windowMs: 15 * 60 * 1000,
  message: "Too many comments. Please try again later.",
});
const followLimiter = rateLimit({
  name: "COMMUNITY_FOLLOW",
  max: 100,
  windowMs: 15 * 60 * 1000,
  message: "Too many follows. Please try again later.",
});
const ticketLimiter = rateLimit({
  name: "COMMUNITY_TICKET",
  max: 60,
  windowMs: 15 * 60 * 1000,
  message: "Too many connections. Please try again later.",
});
const profileLimiter = rateLimit({
  name: "COMMUNITY_PROFILE",
  max: 30,
  windowMs: 15 * 60 * 1000,
  message: "Too many changes. Please try again later.",
});
const liveChatLimiter = rateLimit({
  name: "COMMUNITY_LIVE_CHAT",
  max: 40,
  windowMs: 60 * 1000,
  message: "Slow down — too many live messages.",
});
const viewLimiter = rateLimit({
  name: "COMMUNITY_POST_VIEW",
  max: 180,
  windowMs: 15 * 60 * 1000,
  message: "Too many post views. Please try again later.",
});

function validationError(res: Response, message: string, errors?: unknown) {
  return res.status(400).json({ message, errors });
}

async function loadPost(id: bigint) {
  return prisma.communityPost.findFirst({
    where: { id, deleted_at: null },
    include: communityPostInclude,
  });
}

communityRouter.post(
  "/auth/login",
  requireCsrf,
  loginIpLimiter,
  communityLoginAccountLimiter,
  validateBody(communityLoginSchema),
  asyncHandler(async (req, res) => {
    const captcha = await requireCaptchaIfEnabled({
      token: req.body?.captchaToken,
      remoteIp: req.ip,
      expectedAction: "login",
    });
    if (!captcha.ok) return res.status(captcha.status).json(captcha.body);

    const raw = String(req.body.identifier || req.body.email || "")
      .trim()
      .replace(/^@/, "");
    const loginId = raw.toLowerCase();
    const user = await prisma.user.findFirst({
      where: {
        deleted_at: null,
        OR: [{ email: loginId }, { username: loginId }],
      },
      include: userWithAvatarInclude,
    });
    if (!user) {
      await verifyPasswordDummy(req.body.password);
      return res.status(401).json({ message: "Invalid email, username, or password" });
    }
    if (!user.password) {
      return res.status(401).json({ message: "Invalid email, username, or password" });
    }
    if (!(await verifyPassword(req.body.password, user.password))) {
      return res.status(401).json({ message: "Invalid email, username, or password" });
    }
    if (user.status !== "active") {
      return res.status(403).json({ message: `Account is ${user.status}` });
    }
    if (isTwoFactorEnabled(user)) {
      const code = typeof req.body.totp_code === "string" ? req.body.totp_code : "";
      if (!code) {
        return res.status(401).json({
          message: "Enter the 6-digit authenticator code",
          code: "TWO_FACTOR_REQUIRED",
        });
      }
      const secret = decryptSecret(user.two_factor_secret);
      if (!secret || !verifyTotpCode(secret, code)) {
        return res.status(401).json({
          message: "Invalid authenticator code",
          code: "TWO_FACTOR_INVALID",
        });
      }
    }

    const { tokens } = await createUserSession({
      userId: user.id,
      role: user.role,
      req,
      loginMethod: "password",
    });
    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date(), last_login_ip: req.ip ?? null },
    });
    return res.json({
      message: "Logged in successfully",
      user: toPublicUser(user),
      ...tokens,
    });
  }),
);

communityRouter.post(
  "/auth/refresh",
  validateBody(communityRefreshSchema),
  asyncHandler(async (req, res) => {
    let payload;
    try {
      payload = verifyRefreshToken(req.body.refreshToken);
    } catch {
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }
    if (!payload.sid) {
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }
    const rotated = await rotateUserSession({
      sessionId: payload.sid,
      userId: BigInt(payload.sub),
      role: payload.role,
      oldRefreshToken: req.body.refreshToken,
      req,
    });
    if (!rotated) {
      return res.status(401).json({ message: "Session revoked or expired — please log in again" });
    }
    return res.json(rotated.tokens);
  }),
);

communityRouter.post("/auth/logout", asyncHandler(handleLogout));

async function loadMe(userId: bigint) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    include: communityMeInclude,
  });
  return user ? toCommunityMe(user) : null;
}

communityRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await loadMe(req.auth!.userId);
    if (!user) return res.status(401).json({ message: "User not found" });
    return res.json({ user });
  }),
);

communityRouter.patch(
  "/me/profile",
  requireAuth,
  profileLimiter,
  validateBody(communityProfileSchema),
  asyncHandler(async (req, res) => {
    const { first_name, last_name, bio, city, whatsapp, facebook, instagram, youtube, tiktok, x, website } =
      req.body;
    const userId = req.auth!.userId;
    const profile = {
      bio: bio || null,
      city: city || null,
      whatsapp: whatsapp || null,
      facebook: facebook || null,
      instagram: instagram || null,
      youtube: youtube || null,
      tiktok: tiktok || null,
      x: x || null,
      website: website || null,
    };
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { first_name, last_name } }),
      prisma.communityProfile.upsert({
        where: { user_id: userId },
        create: { user_id: userId, ...profile },
        update: profile,
      }),
    ]);
    return res.json({ message: "Profile saved", user: await loadMe(userId) });
  }),
);

communityRouter.post(
  "/me/avatar",
  requireAuth,
  profileLimiter,
  (req, res, next) => {
    avatarUpload.single("avatar")(req, res, (err: unknown) => {
      if (!err) return next();
      const tooLarge = (err as { code?: string }).code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        message: tooLarge
          ? `Image must be ${AVATAR_MAX_BYTES / (1024 * 1024)} MB or smaller`
          : err instanceof Error
            ? err.message
            : "Upload failed",
        code: tooLarge ? "AVATAR_TOO_LARGE" : "AVATAR_UPLOAD_FAILED",
      });
    });
  },
  asyncHandler(uploadAvatar),
);

communityRouter.get(
  "/people/:key",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = communityPersonQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return validationError(res, parsed.error.issues[0]?.message ?? "Invalid query");
    }
    const person = await findCommunityPerson(String(req.params.key));
    if (!person) return res.status(404).json({ message: "This page does not exist" });

    const { cursor, limit } = parsed.data;
    await backfillLiveReplayPosts();
    const mine = { user_id: person.id, ...communityPostListWhere(req.auth, person.id) };
    const [postCount, followerCount, followingCount, follow, live, rows] = await Promise.all([
      prisma.communityPost.count({ where: mine }),
      prisma.communityFollow.count({ where: { following_id: person.id, follower: { deleted_at: null, status: "active" } } }),
      prisma.communityFollow.count({ where: { follower_id: person.id, following: { deleted_at: null, status: "active" } } }),
      followState(req.auth?.userId, person.id),
      prisma.communityLive.findFirst({
        where: { host_id: person.id, ...openLiveWhere() },
        select: { id: true, title: true },
        orderBy: { started_at: "desc" },
      }),
      prisma.communityPost.findMany({
        where: { ...mine, ...(cursor ? { id: { lt: BigInt(cursor) } } : {}) },
        include: communityPostInclude,
        orderBy: { id: "desc" },
        take: limit + 1,
      }),
    ]);
    const page = rows.slice(0, limit);
    const liked = await likedPostIds(req.auth?.userId, page.map((row) => row.id));
    return res.json({
      person: {
        ...toCommunityAuthor(person),
        bio: person.communityProfile?.bio ?? null,
        city: person.communityProfile?.city ?? null,
        ...communityProfileLinks(person.communityProfile),
        joined_at: person.created_at,
        post_count: postCount,
        follower_count: followerCount,
        following_count: followingCount,
        ...follow,
        live: live ? { id: live.id.toString(), title: live.title } : null,
      },
      posts: page.map((row) => toCommunityPost(row, liked.has(row.id.toString()))),
      next_cursor: rows.length > limit ? page[page.length - 1]!.id.toString() : null,
    });
  }),
);

/** PUT follows and DELETE unfollows. Both can be repeated safely. */
const setFollow = (follow: boolean) =>
  asyncHandler(async (req: Request, res: Response) => {
    const person = await findCommunityPerson(String(req.params.key));
    if (!person) return res.status(404).json({ message: "This page does not exist" });
    const pair = { follower_id: req.auth!.userId, following_id: person.id };
    if (pair.follower_id === pair.following_id) {
      return res.status(400).json({ message: "You cannot follow your own page" });
    }
    if (follow) {
      await prisma.communityFollow.createMany({ data: [pair], skipDuplicates: true });
      notifyCommunityUser(person.id, { type: "follow", actorId: pair.follower_id });
    } else await prisma.communityFollow.deleteMany({ where: pair });
    const followerCount = await prisma.communityFollow.count({
      where: { following_id: person.id, follower: { deleted_at: null, status: "active" } },
    });
    return res.json({ ...(await followState(pair.follower_id, person.id)), follower_count: followerCount });
  });

communityRouter.put("/people/:key/follow", requireAuth, followLimiter, setFollow(true));
communityRouter.delete("/people/:key/follow", requireAuth, followLimiter, setFollow(false));

/** The bell on a followed page. */
communityRouter.patch(
  "/people/:key/follow",
  requireAuth,
  followLimiter,
  validateBody(communityFollowNotifySchema),
  asyncHandler(async (req, res) => {
    const person = await findCommunityPerson(String(req.params.key));
    if (!person) return res.status(404).json({ message: "This page does not exist" });
    const changed = await prisma.communityFollow.updateMany({
      where: { follower_id: req.auth!.userId, following_id: person.id },
      data: { notify: req.body.notify },
    });
    if (changed.count === 0) return res.status(409).json({ message: "Follow the page first" });
    return res.json({ notify: req.body.notify });
  }),
);

communityRouter.get(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => res.json(await listCommunityNotifications(req.auth!.userId))),
);

communityRouter.post(
  "/notifications/read",
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.communityNotification.updateMany({
      where: { user_id: req.auth!.userId, read_at: null },
      data: { read_at: new Date() },
    });
    return res.json({ unread_count: 0 });
  }),
);

/** One-time ticket for the real-time channel: the login cookie is httpOnly, so scripts cannot send it. */
communityRouter.post(
  "/notifications/ticket",
  requireAuth,
  ticketLimiter,
  asyncHandler(async (req, res) =>
    res.json({ ticket: signCommunityTicket(req.auth!.userId), path: COMMUNITY_WS_PATH }),
  ),
);

communityRouter.get(
  "/feed",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const parsed = communityFeedQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return validationError(res, parsed.error.issues[0]?.message ?? "Invalid query");
    }
    await backfillLiveReplayPosts();
    const { q, kind, cursor, limit, following, seed: seedQuery } = parsed.data;
    if (following && !req.auth) {
      return res.status(401).json({ message: "Sign in to see posts from pages you follow" });
    }
    const rankedHome = Boolean(req.auth) && !following;
    const randomGuest = !req.auth && !following && !q;
    const offset = rankedHome || randomGuest ? (cursor ? Number(cursor) : 0) : 0;
    const cursorId = !rankedHome && !randomGuest && cursor ? parseBigIntId(cursor) : null;

    const lives =
      !cursor && kind !== "text" && kind !== "image" && kind !== "video" && kind !== "mixed"
        ? await prisma.communityLive.findMany({
            where: { status: "live" },
            include: communityLiveInclude,
            orderBy: { started_at: "desc" },
            take: 12,
          })
        : [];

    const where = {
      ...communityPostListWhere(req.auth),
      ...(cursorId ? { id: { lt: cursorId } } : {}),
      ...(kind && kind !== "live" ? { kind } : {}),
      ...(following ? { author: { communityFollowers: { some: { follower_id: req.auth!.userId } } } } : {}),
      ...(q
        ? {
            OR: [
              { body: { contains: q } },
              { author: { first_name: { contains: q } } },
              { author: { last_name: { contains: q } } },
              { product: { name: { contains: q } } },
            ],
          }
        : {}),
    };

    let pageIds: bigint[] = [];
    let nextCursor: string | null = null;
    let seed: number | undefined;

    if (randomGuest) {
      seed = seedQuery ?? newFeedSeed();
      const rows = await prisma.communityPost.findMany({
        where,
        select: { id: true },
        take: CANDIDATE_LIMIT,
        orderBy: { id: "desc" },
      });
      const shuffled = shuffleWithSeed(
        rows.map((row) => row.id),
        seed,
      );
      pageIds = shuffled.slice(offset, offset + limit);
      nextCursor = offset + limit < shuffled.length ? String(offset + limit) : null;
    } else if (rankedHome) {
      const rows = await prisma.communityPost.findMany({
        where,
        select: {
          id: true,
          user_id: true,
          product_id: true,
          kind: true,
          like_count: true,
          comment_count: true,
          created_at: true,
        },
        take: CANDIDATE_LIMIT,
        orderBy: { created_at: "desc" },
      });
      const ranked = await rankCommunityFeed(req.auth!.userId, rows);
      pageIds = ranked.slice(offset, offset + limit).map((row) => row.id);
      nextCursor = offset + limit < ranked.length ? String(offset + limit) : null;
    } else {
      const posts = await prisma.communityPost.findMany({
        where,
        include: communityPostInclude,
        orderBy: { id: "desc" },
        take: limit + 1,
      });
      const page = posts.slice(0, limit);
      const liked = await likedPostIds(
        req.auth?.userId,
        page.map((row) => row.id),
      );
      return res.json({
        lives: lives.map(toCommunityLive),
        posts: page.map((row) => toCommunityPost(row, liked.has(row.id.toString()))),
        next_cursor: posts.length > limit ? page[page.length - 1]?.id.toString() ?? null : null,
      });
    }

    const unordered = pageIds.length
      ? await prisma.communityPost.findMany({
          where: { id: { in: pageIds }, ...communityPostListWhere(req.auth) },
          include: communityPostInclude,
        })
      : [];
    const byId = new Map(unordered.map((row) => [row.id.toString(), row]));
    const page = pageIds
      .map((id) => byId.get(id.toString()))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    const liked = await likedPostIds(
      req.auth?.userId,
      page.map((row) => row.id),
    );
    return res.json({
      lives: lives.map(toCommunityLive),
      posts: page.map((row) => toCommunityPost(row, liked.has(row.id.toString()))),
      next_cursor: nextCursor,
      ...(seed ? { seed } : {}),
    });
  }),
);

communityRouter.get(
  "/posts/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    // Slug, or an id from an older link.
    const key = String(req.params.id);
    const numericId = parseBigIntId(key);
    if (!numericId && !/^[a-z0-9-]{1,191}$/.test(key)) {
      return res.status(404).json({ message: "Post not found" });
    }
    const post = await prisma.communityPost.findFirst({
      where: { ...(numericId ? { id: numericId } : { slug: key }), deleted_at: null },
      include: communityPostInclude,
    });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    const id = post.id;
    const authorLive = await prisma.communityLive.findFirst({
      where: { host_id: post.user_id, ...openLiveWhere() },
      select: { id: true, title: true },
      orderBy: { started_at: "desc" },
    });
    const liked = await likedPostIds(req.auth?.userId, [post.id]);
    if (req.auth) {
      await recordCommunityPostView(req.auth.userId, post.id, post.user_id).catch(() => undefined);
    }
    return res.json({
      post: toCommunityPost(post, liked.has(post.id.toString())),
      author_following: (await followState(req.auth?.userId, post.user_id)).following,
      author_live: authorLive ? { id: authorLive.id.toString(), title: authorLive.title } : null,
      comments: await listCommunityPostComments(id),
    });
  }),
);

communityRouter.post(
  "/posts",
  requireAuth,
  postLimiter,
  validateBody(communityCreatePostSchema),
  asyncHandler(async (req, res) => {
    const body = String(req.body.body ?? "").trim();
    const productId = req.body.product_id ? parseBigIntId(req.body.product_id) : null;
    if (req.body.product_id && !productId) {
      return res.status(400).json({ message: "Invalid product" });
    }
    if (productId) {
      const product = await prisma.product.findFirst({
        where: { id: productId, deleted_at: null, status: "active" },
        select: { id: true },
      });
      if (!product) return res.status(400).json({ message: "Product is not available" });
    }
    const created = await createCommunityPost({
      user_id: req.auth!.userId,
      body,
      product_id: productId,
      kind: "text",
      audience: req.body.audience === "followers" ? "followers" : "public",
    });
    if (!req.body.media_pending) {
      notifyCommunityFollowers({ type: "post", actorId: created.user_id, postId: created.id });
    }
    return res.status(201).json({ post: toCommunityPost(created, false) });
  }),
);

communityRouter.post(
  "/posts/:id/media",
  requireAuth,
  postLimiter,
  (req, res, next) => {
    communityMediaUpload.fields([
      { name: "images", maxCount: COMMUNITY_IMAGE_MAX_FILES },
      { name: "video", maxCount: 1 },
    ])(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : "Upload failed";
        return res.status(400).json({ message, code: "UPLOAD_FAILED" });
      }
      return next();
    });
  },
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await loadPost(id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.user_id !== req.auth!.userId) {
      return res.status(403).json({ message: "You can only add media to your own post" });
    }
    const imageName = communityImageBaseName({
      shopSlug: post.author.vendorProfile?.slug,
      productSlug: post.product?.slug,
      postId: id,
    });

    const files = req.files as
      | { images?: Express.Multer.File[]; video?: Express.Multer.File[] }
      | undefined;
    const images = files?.images ?? [];
    const video = files?.video?.[0];
    if (images.length === 0 && !video) {
      return res.status(400).json({ message: "Attach a photo or a video" });
    }

    const existing = await prisma.communityPostMedia.count({ where: { post_id: id } });
    if (existing + images.length + (video ? 1 : 0) > COMMUNITY_IMAGE_MAX_FILES + 1) {
      return res.status(400).json({ message: "A post can hold up to 6 photos and 1 video" });
    }

    let sort = existing;
    for (const file of images) {
      if (file.size > COMMUNITY_IMAGE_MAX_BYTES) {
        return res.status(400).json({ message: "Each photo must be 2 MB or smaller" });
      }
      const saved = await finalizeCommunityImage(uploadBytes(file), file.mimetype, imageName);
      if (!saved.ok) return res.status(400).json({ message: saved.message, code: saved.code });
      const media = await prisma.media.create({
        data: {
          user_id: req.auth!.userId,
          disk: currentMediaDisk(),
          file_name: saved.fileName,
          original_name: sanitizeOriginalName(file.originalname),
          file_path: COMMUNITY_IMAGE_RELATIVE,
          file_size: BigInt(saved.size),
          mime_type: saved.mime,
          dimensions: saved.width && saved.height ? { width: saved.width, height: saved.height } : undefined,
          collection_name: "community_media",
          is_public: true,
          mediable_type: "CommunityPost",
          mediable_id: id,
          sort_order: sort,
        },
      });
      await prisma.communityPostMedia.create({
        data: { post_id: id, media_id: media.id, kind: "image", sort_order: sort },
      });
      sort += 1;
    }

    if (video) {
      if (video.size > COMMUNITY_VIDEO_MAX_BYTES) {
        return res.status(400).json({ message: "Video must be 20 MB or smaller" });
      }
      const alreadyVideo = await prisma.communityPostMedia.findFirst({
        where: { post_id: id, kind: "video" },
      });
      if (alreadyVideo) {
        return res.status(400).json({ message: "This post already has a video" });
      }
      const saved = await finalizeCommunityVideo(uploadBytes(video), video.mimetype);
      if (!saved.ok) return res.status(400).json({ message: saved.message, code: saved.code });
      const media = await prisma.media.create({
        data: {
          user_id: req.auth!.userId,
          disk: currentMediaDisk(),
          file_name: saved.fileName,
          original_name: sanitizeOriginalName(video.originalname),
          file_path: COMMUNITY_MEDIA_RELATIVE,
          file_size: BigInt(saved.size),
          mime_type: saved.mime,
          collection_name: "community_media",
          is_public: true,
          mediable_type: "CommunityPost",
          mediable_id: id,
          sort_order: sort,
        },
      });
      await prisma.communityPostMedia.create({
        data: { post_id: id, media_id: media.id, kind: "video", sort_order: sort },
      });
    }

    await refreshPostKind(id);
    const fresh = await loadPost(id);
    if (existing === 0) notifyCommunityFollowers({ type: "post", actorId: post.user_id, postId: id });
    return res.json({ post: toCommunityPost(fresh!, false) });
  }),
);

communityRouter.patch(
  "/posts/:id",
  requireAuth,
  postLimiter,
  validateBody(communityUpdatePostSchema),
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await loadPost(id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.user_id !== req.auth!.userId) {
      return res.status(403).json({ message: "You can only edit your own post" });
    }
    const body = req.body.body === undefined ? post.body : String(req.body.body ?? "").trim();
    const rawProduct = req.body.product_id;
    const productId =
      rawProduct === undefined
        ? post.product_id
        : rawProduct
          ? parseBigIntId(rawProduct)
          : null;
    if (rawProduct && !productId) {
      return res.status(400).json({ message: "Invalid product" });
    }
    if (productId && productId !== post.product_id) {
      const product = await prisma.product.findFirst({
        where: { id: productId, deleted_at: null, status: "active" },
        select: { id: true },
      });
      if (!product) return res.status(400).json({ message: "Product is not available" });
    }
    const mediaCount = await prisma.communityPostMedia.count({ where: { post_id: id } });
    if (!body && !productId && mediaCount === 0) {
      return res.status(400).json({ message: "Write something, or keep a photo, a video or a product." });
    }
    await prisma.communityPost.update({
      where: { id },
      data: {
        body,
        product_id: productId,
        ...(req.body.audience ? { audience: req.body.audience } : {}),
        ...(typeof req.body.published === "boolean" ? { published: req.body.published } : {}),
      },
    });
    const fresh = await loadPost(id);
    const liked = await likedPostIds(req.auth!.userId, [id]);
    return res.json({ post: toCommunityPost(fresh!, liked.has(id.toString())) });
  }),
);

communityRouter.delete(
  "/posts/:id/media/:mediaId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    const mediaId = parseBigIntId(req.params.mediaId);
    if (!id || !mediaId) return res.status(404).json({ message: "Post not found" });
    const post = await loadPost(id);
    if (!post) return res.status(404).json({ message: "Post not found" });
    if (post.user_id !== req.auth!.userId) {
      return res.status(403).json({ message: "You can only edit your own post" });
    }
    const item = await prisma.communityPostMedia.findFirst({
      where: { id: mediaId, post_id: id },
      include: { media: true },
    });
    if (!item) return res.status(404).json({ message: "That photo or video is not on this post" });
    await prisma.communityPostMedia.delete({ where: { id: item.id } });
    await prisma.media.delete({ where: { id: item.media_id } }).catch(() => undefined);
    await deleteMediaFile(item.media.file_path, item.media.file_name);
    await refreshPostKind(id);
    const fresh = await loadPost(id);
    const liked = await likedPostIds(req.auth!.userId, [id]);
    return res.json({ post: toCommunityPost(fresh!, liked.has(id.toString())) });
  }),
);

communityRouter.delete(
  "/posts/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await prisma.communityPost.findFirst({ where: { id, deleted_at: null } });
    if (!post) return res.status(404).json({ message: "Post not found" });
    const staff = ["super_admin", "admin", "moderator"].includes(req.auth!.role);
    if (post.user_id !== req.auth!.userId && !staff) {
      return res.status(403).json({ message: "You can only delete your own post" });
    }
    await prisma.communityPost.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return res.json({ message: "Post deleted" });
  }),
);

communityRouter.post(
  "/posts/:id/view",
  requireAuth,
  viewLimiter,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await prisma.communityPost.findFirst({
      where: { id, deleted_at: null },
      select: { id: true, user_id: true, published: true, audience: true, deleted_at: true },
    });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    await recordCommunityPostView(req.auth!.userId, post.id, post.user_id);
    return res.json({ ok: true });
  }),
);

communityRouter.post(
  "/posts/:id/react",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await prisma.communityPost.findFirst({ where: { id, deleted_at: null } });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    const existing = await prisma.communityReaction.findUnique({
      where: { post_id_user_id: { post_id: id, user_id: req.auth!.userId } },
    });
    if (existing) {
      await prisma.$transaction([
        prisma.communityReaction.delete({
          where: { post_id_user_id: { post_id: id, user_id: req.auth!.userId } },
        }),
        prisma.communityPost.update({
          where: { id },
          data: { like_count: { decrement: 1 } },
        }),
      ]);
      const fresh = await prisma.communityPost.findUnique({ where: { id }, select: { like_count: true } });
      return res.json({ liked: false, like_count: Math.max(0, fresh?.like_count ?? 0) });
    }
    await prisma.$transaction([
      prisma.communityReaction.create({
        data: { post_id: id, user_id: req.auth!.userId },
      }),
      prisma.communityPost.update({
        where: { id },
        data: { like_count: { increment: 1 } },
      }),
    ]);
    const fresh = await prisma.communityPost.findUnique({ where: { id }, select: { like_count: true } });
    notifyCommunityUser(post.user_id, { type: "like", actorId: req.auth!.userId, postId: id });
    return res.json({ liked: true, like_count: fresh?.like_count ?? 1 });
  }),
);

communityRouter.get(
  "/posts/:id/comments",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const parsed = communityCommentListQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return validationError(res, parsed.error.issues[0]?.message ?? "Invalid query");
    }
    const post = await prisma.communityPost.findFirst({
      where: { id, deleted_at: null },
      select: { id: true, user_id: true, published: true, audience: true, deleted_at: true, comment_count: true },
    });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    return res.json({
      comments: await listCommunityPostComments(id, parsed.data.limit ?? 400),
      comment_count: post.comment_count,
    });
  }),
);

communityRouter.post(
  "/posts/:id/comments",
  requireAuth,
  commentLimiter,
  validateBody(communityPostCommentSchema),
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Post not found" });
    const post = await prisma.communityPost.findFirst({ where: { id, deleted_at: null } });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    let parentId: bigint | null = null;
    let parentAuthorId: bigint | null = null;
    if (req.body.parent_id) {
      const asked = parseBigIntId(req.body.parent_id);
      if (!asked) return res.status(400).json({ message: "That comment is not on this post" });
      const parent = await prisma.communityComment.findFirst({
        where: { id: asked, post_id: id, deleted_at: null },
        select: { id: true, parent_id: true, user_id: true },
      });
      if (!parent) return res.status(404).json({ message: "Comment not found" });
      parentId = parent.parent_id ?? parent.id;
      if (parent.parent_id) {
        const root = await prisma.communityComment.findFirst({
          where: { id: parent.parent_id, post_id: id, deleted_at: null },
          select: { id: true, user_id: true },
        });
        if (!root) return res.status(404).json({ message: "Comment not found" });
        parentAuthorId = parent.user_id;
      } else {
        parentAuthorId = parent.user_id;
      }
    }
    const comment = await prisma.communityComment.create({
      data: { post_id: id, user_id: req.auth!.userId, parent_id: parentId, body: req.body.body },
      include: communityCommentInclude,
    });
    const fresh = await prisma.communityPost.update({
      where: { id },
      data: { comment_count: { increment: 1 } },
      select: { comment_count: true },
    });
    notifyCommunityUser(post.user_id, { type: "comment", actorId: req.auth!.userId, postId: id });
    if (parentAuthorId && parentAuthorId !== post.user_id) {
      notifyCommunityUser(parentAuthorId, { type: "comment", actorId: req.auth!.userId, postId: id });
    }
    return res.status(201).json({
      comment: toCommunityComment(comment),
      comment_count: fresh.comment_count,
    });
  }),
);

communityRouter.patch(
  "/posts/:id/comments/:commentId",
  requireAuth,
  commentLimiter,
  validateBody(communityCommentSchema),
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    const commentId = parseBigIntId(req.params.commentId);
    if (!id || !commentId) return res.status(404).json({ message: "Comment not found" });
    const post = await prisma.communityPost.findFirst({
      where: { id, deleted_at: null },
      select: { id: true, user_id: true, published: true, audience: true, deleted_at: true },
    });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    const existing = await prisma.communityComment.findFirst({
      where: { id: commentId, post_id: id, deleted_at: null },
      select: { id: true, user_id: true },
    });
    if (!existing) return res.status(404).json({ message: "Comment not found" });
    if (existing.user_id !== req.auth!.userId) {
      return res.status(403).json({ message: "You can only edit your own comment" });
    }
    const comment = await prisma.communityComment.update({
      where: { id: commentId },
      data: { body: req.body.body },
      include: communityCommentInclude,
    });
    return res.json({ comment: toCommunityComment(comment) });
  }),
);

communityRouter.delete(
  "/posts/:id/comments/:commentId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    const commentId = parseBigIntId(req.params.commentId);
    if (!id || !commentId) return res.status(404).json({ message: "Comment not found" });
    const post = await prisma.communityPost.findFirst({
      where: { id, deleted_at: null },
      select: { id: true, user_id: true, published: true, audience: true, deleted_at: true, comment_count: true },
    });
    if (!post || !(await canSeeCommunityPost(post, req.auth?.userId))) {
      return res.status(404).json({ message: "Post not found" });
    }
    const existing = await prisma.communityComment.findFirst({
      where: { id: commentId, post_id: id, deleted_at: null },
      select: { id: true, user_id: true, parent_id: true },
    });
    if (!existing) return res.status(404).json({ message: "Comment not found" });
    const staff = ["super_admin", "admin", "moderator"].includes(req.auth!.role);
    const allowed =
      existing.user_id === req.auth!.userId || post.user_id === req.auth!.userId || staff;
    if (!allowed) return res.status(403).json({ message: "You cannot delete this comment" });
    const now = new Date();
    const removed = await prisma.$transaction(async (tx) => {
      const ids = existing.parent_id
        ? [existing.id]
        : (
            await tx.communityComment.findMany({
              where: { post_id: id, deleted_at: null, OR: [{ id: existing.id }, { parent_id: existing.id }] },
              select: { id: true },
            })
          ).map((row) => row.id);
      const result = await tx.communityComment.updateMany({
        where: { id: { in: ids }, deleted_at: null },
        data: { deleted_at: now },
      });
      if (result.count > 0) {
        await tx.communityPost.update({
          where: { id },
          data: { comment_count: { decrement: result.count } },
        });
      }
      return result.count;
    });
    let fresh = await prisma.communityPost.findUnique({ where: { id }, select: { comment_count: true } });
    if (fresh && fresh.comment_count < 0) {
      fresh = await prisma.communityPost.update({
        where: { id },
        data: { comment_count: 0 },
        select: { comment_count: true },
      });
    }
    return res.json({
      message: removed > 0 ? "Comment deleted" : "Comment already deleted",
      comment_count: Math.max(0, fresh?.comment_count ?? 0),
    });
  }),
);

communityRouter.get(
  "/lives",
  optionalAuth,
  asyncHandler(async (req, res) => {
    await backfillLiveReplayPosts();
    const [lives, replays] = await Promise.all([
      prisma.communityLive.findMany({
        where: { status: "live" },
        include: communityLiveInclude,
        orderBy: { started_at: "desc" },
        take: 24,
      }),
      prisma.communityLive.findMany({
        where: communityReplayListWhere(req.auth),
        include: communityLiveInclude,
        orderBy: { ended_at: "desc" },
        take: 12,
      }),
    ]);
    return res.json({
      lives: lives.map(toCommunityLive),
      replays: replays.map(toCommunityLive),
    });
  }),
);

communityRouter.get(
  "/lives/:id",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const live = await prisma.communityLive.findUnique({
      where: { id },
      include: communityLiveInclude,
    });
    if (!live) return res.status(404).json({ message: "Live not found" });
    if (!(await canSeeCommunityLiveReplay(live.id, live.status, req.auth?.userId))) {
      return res.status(404).json({ message: "Live not found" });
    }
    if (live.status === "live") {
      await prisma.communityLive.update({
        where: { id },
        data: { viewer_count: { increment: 1 } },
      });
      live.viewer_count += 1;
    }
    return res.json({ live: toCommunityLive(live) });
  }),
);

communityRouter.post(
  "/lives",
  requireAuth,
  postLimiter,
  validateBody(communityLiveStartSchema),
  asyncHandler(async (req, res) => {
    const open = await prisma.communityLive.findFirst({
      where: { host_id: req.auth!.userId, status: "live" },
    });
    if (open) {
      return res.status(409).json({
        message: "You already have a live stage open",
        code: "LIVE_ALREADY_OPEN",
        live_id: open.id.toString(),
      });
    }
    const productIds = (req.body.product_ids as string[] | undefined) ?? [];
    const parsedIds = productIds
      .map((value) => parseBigIntId(value))
      .filter((value): value is bigint => Boolean(value));
    if (parsedIds.length) {
      const count = await prisma.product.count({
        where: { id: { in: parsedIds }, deleted_at: null, status: "active" },
      });
      if (count !== parsedIds.length) {
        return res.status(400).json({ message: "One of the pinned products is not available" });
      }
    }
    const vendorId = await vendorIdForHost(req.auth!.userId);
    const playback =
      typeof req.body.playback_url === "string" && req.body.playback_url.trim()
        ? req.body.playback_url.trim()
        : null;
    const live = await prisma.communityLive.create({
      data: {
        host_id: req.auth!.userId,
        vendor_id: vendorId,
        title: req.body.title,
        playback_url: playback,
        featured_product_id: parsedIds[0] ?? null,
        products: {
          create: parsedIds.map((productId, index) => ({
            product_id: productId,
            sort_order: index,
          })),
        },
      },
      include: communityLiveInclude,
    });
    notifyCommunityFollowers({ type: "live", actorId: live.host_id, liveId: live.id });
    return res.status(201).json({ live: toCommunityLive(live) });
  }),
);

communityRouter.post(
  "/lives/:id/recording",
  requireAuth,
  postLimiter,
  (req, res, next) => {
    communityLiveRecordingUpload.single("video")(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : "Upload failed";
        return res.status(400).json({ message, code: "UPLOAD_FAILED" });
      }
      return next();
    });
  },
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const live = await prisma.communityLive.findUnique({ where: { id } });
    if (!live) return res.status(404).json({ message: "Live not found" });
    if (live.host_id !== req.auth!.userId) {
      return res.status(403).json({ message: "Only the host can save this recording" });
    }
    if (live.status !== "live") {
      return res.status(409).json({ message: "This live already ended", code: "LIVE_ENDED" });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ message: "Attach the stage recording" });
    if (file.size > COMMUNITY_LIVE_RECORDING_MAX_BYTES) {
      return res.status(400).json({ message: "Recording must be 40 MB or smaller" });
    }
    const saved = await finalizeCommunityVideo(
      uploadBytes(file),
      file.mimetype,
      COMMUNITY_LIVE_RECORDING_MAX_BYTES,
    );
    if (!saved.ok) return res.status(400).json({ message: saved.message, code: saved.code });
    const media = await prisma.media.create({
      data: {
        user_id: req.auth!.userId,
        disk: currentMediaDisk(),
        file_name: saved.fileName,
        original_name: sanitizeOriginalName(file.originalname),
        file_path: COMMUNITY_MEDIA_RELATIVE,
        file_size: BigInt(saved.size),
        mime_type: saved.mime,
        collection_name: "community_media",
        is_public: true,
        mediable_type: "CommunityLive",
        mediable_id: id,
      },
    });
    const playback = mediaPublicUrl(media);
    const updated = await prisma.communityLive.update({
      where: { id },
      data: { playback_url: playback },
      include: communityLiveInclude,
    });
    return res.json({ live: toCommunityLive(updated) });
  }),
);

communityRouter.post(
  "/lives/:id/end",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const live = await prisma.communityLive.findUnique({ where: { id } });
    if (!live) return res.status(404).json({ message: "Live not found" });
    const staff = ["super_admin", "admin", "moderator"].includes(req.auth!.role);
    if (live.host_id !== req.auth!.userId && !staff) {
      return res.status(403).json({ message: "Only the host can end this live" });
    }
    if (live.status === "ended") {
      return res.status(409).json({ message: "This live already ended", code: "LIVE_ENDED" });
    }
    const updated = await prisma.communityLive.update({
      where: { id },
      data: { status: "ended", ended_at: new Date() },
      include: communityLiveInclude,
    });
    const replay = await publishLiveReplay(id);
    if (replay) {
      notifyCommunityFollowers({ type: "post", actorId: updated.host_id, postId: replay.id });
    }
    return res.json({ live: toCommunityLive(updated) });
  }),
);

communityRouter.patch(
  "/lives/:id/feature",
  requireAuth,
  validateBody(communityLiveFeatureSchema),
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const live = await prisma.communityLive.findUnique({ where: { id } });
    if (!live || live.status !== "live") {
      return res.status(404).json({ message: "Live not found" });
    }
    if (live.host_id !== req.auth!.userId) {
      return res.status(403).json({ message: "Only the host can pin a product" });
    }
    const productId = req.body.product_id ? parseBigIntId(req.body.product_id) : null;
    if (req.body.product_id && !productId) {
      return res.status(400).json({ message: "Invalid product" });
    }
    if (productId) {
      const linked = await prisma.communityLiveProduct.findUnique({
        where: { live_id_product_id: { live_id: id, product_id: productId } },
      });
      if (!linked) {
        return res.status(400).json({ message: "Pin a product that is already on this stage" });
      }
    }
    const updated = await prisma.communityLive.update({
      where: { id },
      data: { featured_product_id: productId },
      include: communityLiveInclude,
    });
    return res.json({ live: toCommunityLive(updated) });
  }),
);

communityRouter.get(
  "/lives/:id/chat",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const parsed = communityLiveChatQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return validationError(res, parsed.error.issues[0]?.message ?? "Invalid query");
    }
    const live = await prisma.communityLive.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!live) return res.status(404).json({ message: "Live not found" });
    if (!(await canSeeCommunityLiveReplay(live.id, live.status, req.auth?.userId))) {
      return res.status(404).json({ message: "Live not found" });
    }
    const after = parsed.data.after ? BigInt(parsed.data.after) : 0n;
    const messages = await prisma.communityLiveMessage.findMany({
      where: { live_id: id, id: { gt: after } },
      include: { author: { include: communityAuthorInclude } },
      orderBy: { id: "asc" },
      take: 50,
    });
    return res.json({
      messages: messages.map((row) => ({
        id: row.id.toString(),
        body: row.body,
        created_at: row.created_at,
        author: toCommunityAuthor(row.author),
      })),
    });
  }),
);

communityRouter.post(
  "/lives/:id/chat",
  requireAuth,
  liveChatLimiter,
  validateBody(communityCommentSchema),
  asyncHandler(async (req, res) => {
    const id = parseBigIntId(req.params.id);
    if (!id) return res.status(404).json({ message: "Live not found" });
    const live = await prisma.communityLive.findUnique({ where: { id } });
    if (!live) return res.status(404).json({ message: "Live not found" });
    if (live.status !== "live") {
      return res.status(409).json({ message: "This live has ended", code: "LIVE_ENDED" });
    }
    const message = await prisma.communityLiveMessage.create({
      data: { live_id: id, user_id: req.auth!.userId, body: req.body.body },
      include: { author: { include: communityAuthorInclude } },
    });
    return res.status(201).json({
      message: {
        id: message.id.toString(),
        body: message.body,
        created_at: message.created_at,
        author: toCommunityAuthor(message.author),
      },
    });
  }),
);

/**
 * For the storefront product page: photo and video posts about a product, and the store's open live.
 * Only posts by the product's own store or Niyenin staff, because nobody reviews member posts
 * before they appear.
 */
communityRouter.get(
  "/products/:slug/activity",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const product = /^[a-z0-9-]{1,191}$/i.test(slug)
      ? await prisma.product.findFirst({
          where: { slug, deleted_at: null, status: "active" },
          select: { id: true, vendor_id: true },
        })
      : null;
    if (!product) return res.status(404).json({ message: "Product not found" });

    const vendorId = product.vendor_id;
    const [posts, live] = await Promise.all([
      prisma.communityPost.findMany({
        where: {
          product_id: product.id,
          deleted_at: null,
          published: true,
          audience: "public",
          kind: { not: "text" },
          author: {
            OR: [
              { role: { in: ["super_admin", "admin", "moderator"] } },
              ...(vendorId
                ? [{ vendorProfile: { id: vendorId } }, { vendorMemberships: { some: { vendor_id: vendorId } } }]
                : []),
            ],
          },
        },
        include: communityPostInclude,
        orderBy: { id: "desc" },
        take: 6,
      }),
      vendorId
        ? prisma.communityLive.findFirst({
            where: { vendor_id: vendorId, ...openLiveWhere() },
            include: communityLiveInclude,
            orderBy: { started_at: "desc" },
          })
        : null,
    ]);
    return res.json({
      posts: posts.map((row) => toCommunityPost(row)),
      live: live ? toCommunityLive(live) : null,
    });
  }),
);

communityRouter.get(
  "/products",
  asyncHandler(async (req, res) => {
    const parsed = communityProductSearchSchema.safeParse(req.query);
    if (!parsed.success) {
      return validationError(res, parsed.error.issues[0]?.message ?? "Invalid query");
    }
    const products = await prisma.product.findMany({
      where: {
        deleted_at: null,
        status: "active",
        ...(parsed.data.q ? { name: { contains: parsed.data.q } } : {}),
      },
      include: { thumbnail: true, vendor: { select: { shop_name: true, slug: true } } },
      orderBy: { id: "desc" },
      take: parsed.data.limit,
    });
    return res.json({
      products: products.map((product) => ({
        id: product.id.toString(),
        name: product.name,
        slug: product.slug,
        price: product.price.toString(),
        thumbnail: product.thumbnail ? mediaPublicUrl(product.thumbnail) : null,
        shop_name: product.vendor?.shop_name ?? null,
      })),
    });
  }),
);
