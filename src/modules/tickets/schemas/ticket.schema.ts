import { z } from "zod";

export const ticketStatusSchema = z.enum([
  "NEW",
  "IN_PROGRESS",
  "ESCALATED",
  "RESOLVED",
  "CLOSED",
]);

export const ticketPrioritySchema = z.enum([
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);

export const createTicketSchema = z.object({
  customerId: z.string().min(1, "Customer ID is required"),
  sessionId: z.string().optional().nullable(),
  formTemplateId: z.string().optional().nullable(),
  category: z.string().default("GENERAL"),
  title: z.string().min(3, "Title must be at least 3 characters").max(200),
  priority: ticketPrioritySchema.default("MEDIUM"),
  formData: z.record(z.string(), z.unknown()),
  attachments: z
    .array(
      z.object({
        fileName: z.string().min(1),
        fileSize: z.number().int().min(1),
        mimeType: z.string().min(1),
        s3Key: z.string().min(1),
      })
    )
    .optional(),
});

export const updateTicketStatusSchema = z.object({
  ticketId: z.string().min(1, "Ticket ID is required"),
  status: ticketStatusSchema,
  notes: z.string().trim().max(1000).optional(),
});

export const updateTicketPrioritySchema = z.object({
  ticketId: z.string().min(1, "Ticket ID is required"),
  priority: ticketPrioritySchema,
});

export const assignTicketSchema = z.object({
  ticketId: z.string().min(1, "Ticket ID is required"),
  assignedAgentId: z.number().int().nullable(),
  notes: z.string().max(500).optional(),
});

export const addTicketActivityNoteSchema = z.object({
  ticketId: z.string().min(1, "Ticket ID is required"),
  notes: z.string().min(1, "Note content cannot be empty").max(2000),
});

export const filterTicketSchema = z.object({
  search: z.string().optional(),
  status: z.union([ticketStatusSchema, z.literal("ALL")]).optional(),
  priority: z.union([ticketPrioritySchema, z.literal("ALL")]).optional(),
  category: z.string().optional(),
  assignedAgentId: z.number().optional(),
  customerId: z.string().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(15),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketStatusInput = z.infer<typeof updateTicketStatusSchema>;
export type AssignTicketInput = z.infer<typeof assignTicketSchema>;
export type AddTicketActivityNoteInput = z.infer<typeof addTicketActivityNoteSchema>;
export type FilterTicketInput = z.infer<typeof filterTicketSchema>;

