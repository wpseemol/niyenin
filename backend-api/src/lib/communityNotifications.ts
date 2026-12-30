import type { CommunityNotificationType, Prisma } from "@prisma/client";
import { prisma } from "./prisma.js";
import { communityAuthorInclude, toCommunityAuthor } from "./community.js";
import { emitToCommunityUsers } from "./communitySocket.js";

const include = {
  actor: { include: communityAuthorInclude },
  post: { select: { slug: true, body: true } },
  live: { select: { id: true, title: true, status: true } },
} satisfies Prisma.CommunityNotificationInclude;

type Row = Prisma.CommunityNotificationGetPayload<{ include: typeof include }>;

function toNotification(row: Row) {
  return {
    id: row.id.toString(),
    type: row.type,
    actor: toCommunityAuthor(row.actor),
    post: row.post ? { slug: row.post.slug, text: row.post.body.slice(0, 120) } : null,
    live: row.live ? { id: row.live.id.toString(), title: row.live.title, open: row.live.status === "live" } : null,
    read: row.read_at !== null,
    created_at: row.created_at,
  };
}

/** What a user may see: nothing about deleted posts or closed accounts. */
function visibleTo(userId: bigint): Prisma.CommunityNotificationWhereInput {
  return {
    user_id: userId,
    actor: { deleted_at: null, status: "active" },
    OR: [{ post_id: null }, { post: { deleted_at: null, published: true } }],
  };
}

export async function listCommunityNotifications(userId: bigint) {
  const where = visibleTo(userId);
  const [rows, unread] = await Promise.all([
    prisma.communityNotification.findMany({ where, include, orderBy: { id: "desc" }, take: 30 }),
    prisma.communityNotification.count({ where: { ...where, read_at: null } }),
  ]);
  return { notifications: rows.map(toNotification), unread_count: unread };
}

type Subject = { type: CommunityNotificationType; actorId: bigint; postId?: bigint; liveId?: bigint };

async function deliver(userIds: bigint[], { type, actorId, postId, liveId }: Subject) {
  if (userIds.length === 0) return;
  const subject = { type, actor_id: actorId, post_id: postId ?? null, live_id: liveId ?? null };
  await prisma.communityNotification.createMany({ data: userIds.map((user_id) => ({ user_id, ...subject })) });
  const sample = await prisma.communityNotification.findFirst({ where: subject, include, orderBy: { id: "desc" } });
  // The id belongs to one receiver, so it is not sent. Clients load their own list after this.
  if (sample) emitToCommunityUsers(userIds, { type: "notification", notification: { ...toNotification(sample), id: null } });
}

/** A notification must never make the action itself fail. */
function inBackground(job: Promise<void>) {
  job.catch((error: unknown) => console.error("[community] notification failed", error));
}

/** New post or live: everyone who follows the page with the bell on. Sent once per post. */
export function notifyCommunityFollowers(subject: Subject & { type: "post" | "live" }) {
  inBackground(
    (async () => {
      const sent = await prisma.communityNotification.findFirst({
        where: { type: subject.type, actor_id: subject.actorId, post_id: subject.postId ?? null, live_id: subject.liveId ?? null },
        select: { id: true },
      });
      if (sent) return;
      const followers = await prisma.communityFollow.findMany({
        where: { following_id: subject.actorId, notify: true, follower: { deleted_at: null, status: "active" } },
        select: { follower_id: true },
      });
      await deliver(followers.map((row) => row.follower_id), subject);
    })(),
  );
}

/** Follow, like or comment: one person. Repeating a like or follow does not notify again. */
export function notifyCommunityUser(userId: bigint, subject: Subject & { type: "follow" | "like" | "comment" }) {
  if (userId === subject.actorId) return;
  inBackground(
    (async () => {
      if (subject.type !== "comment") {
        const sent = await prisma.communityNotification.findFirst({
          where: { user_id: userId, actor_id: subject.actorId, type: subject.type, post_id: subject.postId ?? null },
          select: { id: true },
        });
        if (sent) return;
      }
      await deliver([userId], subject);
    })(),
  );
}
