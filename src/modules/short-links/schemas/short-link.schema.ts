import { z } from "zod";
import { RESERVED_SLUGS, SLUG_REGEX } from "../constants";

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required.")
  .max(100, "Slug must be at most 100 characters.")
  .regex(SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens.")
  .refine(
    (val) => !(RESERVED_SLUGS as readonly string[]).includes(val),
    "This slug is reserved and cannot be used."
  );

export const redirectUrlSchema = z
  .string()
  .trim()
  .min(1, "Destination URL is required.")
  .max(2048, "Destination URL must be at most 2048 characters.")
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Destination URL must start with http:// or https://.");

export const createShortLinkSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(255, "Name is too long."),
  slug: slugSchema,
  redirectLink: redirectUrlSchema,
  isActive: z.boolean().default(true),
});

export const updateShortLinkSchema = createShortLinkSchema.extend({
  id: z.coerce.number().int().positive(),
});

export const toggleShortLinkSchema = z.object({
  id: z.coerce.number().int().positive(),
  isActive: z.boolean(),
});

export const checkSlugSchema = z.object({
  slug: slugSchema,
  excludeId: z.coerce.number().int().positive().optional(),
});

export const shortLinkIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listShortLinksSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  trash: z.boolean().default(false),
});
