/**
 * Product posts from the official Niyenin Gadgets store for the community lookbook.
 * Run with `pnpm seed:community-posts`. Safe to run again: a product the store has
 * already posted about is skipped, including posts that were deleted on purpose.
 */
import fs from "node:fs";
import path from "node:path";
import { currentMediaDisk } from "../src/config/storage.config.js";
import {
  COMMUNITY_IMAGE_RELATIVE,
  communityImageBaseName,
  finalizeCommunityImage,
} from "../src/lib/communityMedia.js";
import { createCommunityPost } from "../src/lib/community.js";
import { prisma } from "../src/lib/prisma.js";

const SHOP_SLUG = "niyenin-gadgets";
const IMAGES_DIR = path.resolve(process.cwd(), "seed-images", "community-post-image");

/** Each product's picture is `<shop>-<product slug>.webp` in IMAGES_DIR. */
const POSTS: Record<string, string> = {
  "beats-solo3-wireless":
    "Red headphones, favourite playlist, phone on silent. What is the first song you would play on these?",
  "streamcam-hd-pro":
    "Online class, client call or first live stream? Tell us what you would use this webcam for.",
  "basilisk-v3-pro": "Gamers, this one is for you. Which game are you playing this week?",
  "corsair-rm850x":
    "Nobody shows off the power supply, but every good PC build starts with one. Who is building a new PC this year?",
  "altoplus-amplified-phone":
    "A desk phone still has its place: the shop counter, the office, or home for your parents. Where would you put this one?",
  "dell-inspiron-15-i5":
    "Assignments in the day, movies at night. One laptop for both. Do you study at a desk or on the bed? Be honest.",
  "lenovo-ideapad-flex-5": "Type on it, fold it back, watch on it. Laptop mode or tent mode, which one are you?",
  "microsoft-surface-pro-9": "Tablet on the bus, laptop at the desk. Would you swap your old laptop for one of these?",
  "sceptre-curved-24": "Curved or flat? We say curved for games. Tell us your side in the notes.",
  "dual-mic-gaming-earbuds":
    "“Can you hear me now?” We all have that one friend whose mic never works. Show them these.",
};

function shuffle<T>(items: T[]) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

async function main() {
  const shop = await prisma.vendor.findFirst({
    where: { slug: SHOP_SLUG, status: "active", deleted_at: null },
    select: { user_id: true, slug: true },
  });
  if (!shop) throw new Error(`Store "${SHOP_SLUG}" was not found or is not active`);

  let created = 0;
  for (const [slug, body] of shuffle(Object.entries(POSTS))) {
    const product = await prisma.product.findFirst({
      where: { slug, status: "active", deleted_at: null, vendor: { slug: SHOP_SLUG } },
      select: { id: true, name: true, slug: true },
    });
    if (!product) {
      console.log(`skip  ${slug}: product not found or not active`);
      continue;
    }
    const posted = await prisma.communityPost.count({
      where: { user_id: shop.user_id, product_id: product.id },
    });
    if (posted > 0) {
      console.log(`skip  ${slug}: already posted`);
      continue;
    }

    const sourceName = `${SHOP_SLUG}-${slug}.webp`;
    const source = fs.readFileSync(path.join(IMAGES_DIR, sourceName));
    const post = await createCommunityPost({
      user_id: shop.user_id,
      product_id: product.id,
      body,
      kind: "image",
    });
    try {
      // Same checks and resize as a real upload.
      const saved = await finalizeCommunityImage(
        source,
        "image/webp",
        communityImageBaseName({ shopSlug: shop.slug, productSlug: product.slug, postId: post.id }),
      );
      if (!saved.ok) throw new Error(saved.message);
      await prisma.communityPostMedia.create({
        data: {
          kind: "image",
          post: { connect: { id: post.id } },
          media: {
            create: {
              user_id: shop.user_id,
              disk: currentMediaDisk(),
              file_name: saved.fileName,
              original_name: sourceName,
              file_path: COMMUNITY_IMAGE_RELATIVE,
              file_size: BigInt(saved.size),
              mime_type: saved.mime,
              dimensions: { width: saved.width, height: saved.height },
              alt_text: product.name,
              collection_name: "community_media",
              is_public: true,
              mediable_type: "CommunityPost",
              mediable_id: post.id,
            },
          },
        },
      });
      created += 1;
      console.log(`post  ${post.id}  ${saved.fileName}`);
    } catch (error) {
      // Leave no post without its picture, so a second run can retry it.
      await prisma.communityPost.delete({ where: { id: post.id } });
      throw error;
    }
  }
  console.log(`${created} new posts.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
