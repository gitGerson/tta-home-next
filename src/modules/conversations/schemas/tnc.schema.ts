import { z } from "zod";

export const updateTncConfigSchema = z.object({
  isActive: z.boolean().default(true),
  title: z
    .string()
    .trim()
    .min(3, "Judul T&C minimal 3 karakter.")
    .max(120, "Judul T&C maksimal 120 karakter."),
  subtitle: z
    .string()
    .trim()
    .max(400, "Subjudul maksimal 400 karakter.")
    .default(""),
  contentHtml: z
    .string()
    .trim()
    .min(10, "Isi dokumen T&C tidak boleh kosong."),
  consentNoticeText: z
    .string()
    .trim()
    .min(5, "Kalimat persetujuan minimal 5 karakter.")
    .max(200, "Kalimat persetujuan maksimal 200 karakter."),
});

export type UpdateTncConfigInput = z.infer<typeof updateTncConfigSchema>;

