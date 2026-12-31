import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const SAMPLE_LINKS = [
  {
    name: "Tong Tji Official Website",
    slug: "official",
    redirectLink: "https://tongtji.com",
    clicks: 1248,
    isActive: true,
    deleted: false,
  },
  {
    name: "Promo Tahun Baru 2027",
    slug: "promo-2027",
    redirectLink: "https://tongtji.com/promo/new-year-2027",
    clicks: 842,
    isActive: true,
    deleted: false,
  },
  {
    name: "Katalog Produk Teh",
    slug: "katalog-teh",
    redirectLink: "https://tongtji.com/products",
    clicks: 519,
    isActive: true,
    deleted: false,
  },
  {
    name: "Lokasi Tea House",
    slug: "tea-house",
    redirectLink: "https://tongtji.com/outlets",
    clicks: 374,
    isActive: true,
    deleted: false,
  },
  {
    name: "Customer Feedback Form",
    slug: "feedback",
    redirectLink: "https://forms.example.com/tongtji-feedback",
    clicks: 96,
    isActive: true,
    deleted: false,
  },
  {
    name: "Campaign Draft Q2",
    slug: "campaign-q2",
    redirectLink: "https://tongtji.com/campaign/q2-draft",
    clicks: 12,
    isActive: false,
    deleted: false,
  },
  {
    name: "Old Ramadan Promo 2026",
    slug: "ramadan-2026",
    redirectLink: "https://tongtji.com/promo/ramadan-2026",
    clicks: 2105,
    isActive: false,
    deleted: true,
  },
  {
    name: "Expired Event Registration",
    slug: "event-expired",
    redirectLink: "https://tongtji.com/events/2026-expo",
    clicks: 63,
    isActive: false,
    deleted: true,
  },
];

async function main() {
  const admin = await prisma.user.findFirst({
    orderBy: { id: "asc" },
    select: { id: true, username: true },
  });

  const userId = admin?.id ?? null;
  console.log(`Seeding sample short links (owner: ${admin?.username ?? "none"})...`);

  for (const item of SAMPLE_LINKS) {
    await prisma.shortLink.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        redirectLink: item.redirectLink,
        clicks: item.clicks,
        isActive: item.isActive,
        deletedAt: item.deleted ? new Date() : null,
        deletedById: item.deleted ? userId : null,
      },
      create: {
        name: item.name,
        slug: item.slug,
        redirectLink: item.redirectLink,
        clicks: item.clicks,
        isActive: item.isActive,
        createdById: userId,
        updatedById: userId,
        deletedAt: item.deleted ? new Date() : null,
        deletedById: item.deleted ? userId : null,
      },
    });
    console.log(`  + /s/${item.slug} (${item.deleted ? "trash" : item.isActive ? "active" : "inactive"})`);
  }

  console.log("Done seeding short links.");
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
