import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "../src/lib/prisma";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "share-files");

// Minimal valid 1x1 emerald PNG
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

// Minimal valid PDF
const TINY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n169\n%%EOF\n"
);

const SAMPLE_FILES = [
  {
    name: "Company Profile 2027",
    slug: "company-profile",
    fileName: "company-profile-2027.pdf",
    mimeType: "application/pdf",
    ext: ".pdf",
    content: TINY_PDF,
    downloads: 342,
    isActive: true,
    deleted: false,
  },
  {
    name: "Tong Tji Brand Badge",
    slug: "brand-badge",
    fileName: "tongtji-badge.png",
    mimeType: "image/png",
    ext: ".png",
    content: TINY_PNG,
    downloads: 187,
    isActive: true,
    deleted: false,
  },
  {
    name: "Outlet Directory CSV",
    slug: "outlet-directory",
    fileName: "outlets-2027.csv",
    mimeType: "text/csv; charset=utf-8",
    ext: ".csv",
    content: Buffer.from("Outlet,City,Status\nTea House Tegal,Tegal,Open\nTea House Semarang,Semarang,Open\nTea House Jakarta,Jakarta,Open\n"),
    downloads: 94,
    isActive: true,
    deleted: false,
  },
  {
    name: "Release Notes Summary",
    slug: "release-notes",
    fileName: "release-notes.txt",
    mimeType: "text/plain; charset=utf-8",
    ext: ".txt",
    content: Buffer.from("Tong Tji App v1.0.0\n- Auth & RBAC\n- 1-on-1 User Chat\n- Short Links\n- Share Files\n"),
    downloads: 48,
    isActive: true,
    deleted: false,
  },
  {
    name: "Draft Price List Q2",
    slug: "price-list-q2",
    fileName: "price-list-q2-draft.csv",
    mimeType: "text/csv; charset=utf-8",
    ext: ".csv",
    content: Buffer.from("SKU,Product,Price\nTT-001,Jasmine Tea,15000\nTT-002,Green Tea,18000\n"),
    downloads: 5,
    isActive: false,
    deleted: false,
  },
  {
    name: "Old Promo Flyer 2026",
    slug: "old-flyer-2026",
    fileName: "promo-flyer-2026.png",
    mimeType: "image/png",
    ext: ".png",
    content: TINY_PNG,
    downloads: 412,
    isActive: false,
    deleted: true,
  },
];

async function main() {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
  const admin = await prisma.user.findFirst({
    orderBy: { id: "asc" },
    select: { id: true, username: true },
  });
  const userId = admin?.id ?? null;

  console.log(`Seeding sample share files (owner: ${admin?.username ?? "none"})...`);
  for (const item of SAMPLE_FILES) {
    const existing = await prisma.shareFile.findUnique({
      where: { slug: item.slug },
      select: { id: true, storageKey: true },
    });

    const storageKey = existing?.storageKey ?? `${Date.now()}-${crypto.randomUUID()}${item.ext}`;
    await fs.writeFile(path.join(STORAGE_ROOT, storageKey), item.content);

    await prisma.shareFile.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        fileName: item.fileName,
        mimeType: item.mimeType,
        size: item.content.byteLength,
        storageKey,
        downloads: item.downloads,
        isActive: item.isActive,
        deletedAt: item.deleted ? new Date() : null,
        deletedById: item.deleted ? userId : null,
      },
      create: {
        name: item.name,
        slug: item.slug,
        fileName: item.fileName,
        mimeType: item.mimeType,
        size: item.content.byteLength,
        storageKey,
        downloads: item.downloads,
        isActive: item.isActive,
        createdById: userId,
        updatedById: userId,
        deletedAt: item.deleted ? new Date() : null,
        deletedById: item.deleted ? userId : null,
      },
    });
    console.log(`  + /f/${item.slug} (${item.deleted ? "trash" : item.isActive ? "active" : "inactive"})`);
  }

  console.log("Done seeding share files.");
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
