import { z } from "zod";

export const homeDepartmentSchema = z.enum(["PRODUKSI", "MARKETING", "AUDIT"]);

export const homePicItemSchema = z.object({
  id: z.string().min(1, "PIC ID cannot be empty"),
  name: z.string().min(1, "PIC Name cannot be empty"),
  email: z.string().email().optional(),
  department: homeDepartmentSchema,
  active: z.boolean().default(true),
  position: z.string().optional(),
});

export const homePicListResponseSchema = z.object({
  status: z.string().optional(),
  data: z.array(homePicItemSchema),
});

export const createHomeWorkOrderInputSchema = z.object({
  ticketId: z.string().min(1),
  ticketNumber: z.string().min(1),
  category: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  department: homeDepartmentSchema,
  picId: z.string().min(1, "PIC harus dipilih"),
  picName: z.string().min(1),
  customer: z.object({
    id: z.string(),
    name: z.string(),
    phone: z.string().optional(),
  }),
  formResponses: z.record(z.string(), z.unknown()).optional().nullable(),
  evidenceUrls: z
    .array(
      z.object({
        fileName: z.string(),
        url: z.string(),
        mimeType: z.string().optional(),
      })
    )
    .optional(),
  originatingAgent: z.object({
    id: z.number().int().positive(),
    name: z.string(),
    email: z.string(),
  }),
  notes: z.string().optional(),
});

export const homeWorkOrderResponseSchema = z.object({
  status: z.enum(["success", "error", "failed"]),
  data: z
    .object({
      id: z.string().optional(),
      wo_id: z.string().optional(),
      woId: z.string().optional(),
    })
    .optional(),
  message: z.string().optional(),
});

export const homeStatusWebhookSchema = z.object({
  event: z.literal("wo_status_updated"),
  woId: z.string().min(1, "Work Order ID wajib diisi"),
  status: z.enum(["IN_PROGRESS", "RESOLVED", "REJECTED"]),
  resolutionNotes: z.string().optional(),
  resolvedAt: z.string().optional(),
  investigatorName: z.string().optional(),
});
