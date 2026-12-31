import { z } from "zod";
import { FILE_SLUG_REGEX, RESERVED_FILE_SLUGS } from "../constants";

export const fileSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Slug is required.")
  .max(100, "Slug must be at most 100 characters.")
  .regex(FILE_SLUG_REGEX, "Slug may only contain lowercase letters, numbers, and hyphens.")
  .refine(
    (val) => !(RESERVED_FILE_SLUGS as readonly string[]).includes(val),
    "This slug is reserved and cannot be used."
  );

export const createShareFileFieldsSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(255, "Name is too long."),
  slug: fileSlugSchema,
  isActive: z.boolean().default(true),
});

export const updateShareFileFieldsSchema = createShareFileFieldsSchema.extend({
  id: z.coerce.number().int().positive(),
});

export const toggleShareFileSchema = z.object({
  id: z.coerce.number().int().positive(),
  isActive: z.boolean(),
});

export const checkFileSlugSchema = z.object({
  slug: fileSlugSchema,
  excludeId: z.coerce.number().int().positive().optional(),
});

export const shareFileIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listShareFilesSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  trash: z.boolean().default(false),
});
