import { z } from "zod";

export const createCannedResponseSchema = z.object({
  shortcut: z
    .string()
    .min(2, "Shortcut minimal 2 karakter")
    .max(64, "Shortcut maksimal 64 karakter")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "Shortcut hanya boleh berisi huruf, angka, tanda strip (-), atau garis bawah (_)"
    )
    .transform((val) => val.toLowerCase()),
  title: z
    .string()
    .min(2, "Judul minimal 2 karakter")
    .max(120, "Judul maksimal 120 karakter")
    .trim(),
  content: z
    .string()
    .min(1, "Konten pesan tidak boleh kosong")
    .trim(),
  category: z.enum(["GENERAL", "PRODUK", "KULINER"]).default("GENERAL"),
  isActive: z.boolean().default(true),
});

export const updateCannedResponseSchema = createCannedResponseSchema.partial().extend({
  id: z.string().min(1, "ID respon cepat wajib diisi"),
});

export const filterCannedResponseSchema = z.object({
  search: z.string().optional(),
  category: z.string().optional(),
  isActive: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
});

export type CreateCannedResponseInput = z.infer<typeof createCannedResponseSchema>;
export type UpdateCannedResponseInput = z.infer<typeof updateCannedResponseSchema>;
export type FilterCannedResponseInput = z.infer<typeof filterCannedResponseSchema>;
