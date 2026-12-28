import { createCommunityPost } from "../src/lib/community.js";
import { prisma } from "../src/lib/prisma.js";

async function main() {
  const existing = await prisma.communityPost.count();
  if (existing > 0) {
    console.log("Community already has posts — skip seed.");
    return;
  }

  const users = await prisma.user.findMany({
    where: { deleted_at: null, status: "active" },
    orderBy: { id: "asc" },
    take: 4,
    select: { id: true, role: true },
  });
  if (users.length === 0) {
    console.log("No active users to author community posts.");
    return;
  }

  const product = await prisma.product.findFirst({
    where: { deleted_at: null, status: "active" },
    select: { id: true },
  });

  const notes = [
    "Morning light on the stall. The clay cups sold before noon.",
    "A short film from the fitting room — linen that actually moves.",
    "Pinned this week’s shoulder bag. Ask the maker anything on stage tonight.",
    "Quiet note: restock the indigo dye before Friday.",
  ];

  for (const [index, user] of users.entries()) {
    await createCommunityPost({
      user_id: user.id,
      body: notes[index] ?? notes[0]!,
      kind: "text",
      product_id: index === 2 ? product?.id ?? null : null,
    });
  }

  console.log(`Seeded ${users.length} lookbook notes.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
