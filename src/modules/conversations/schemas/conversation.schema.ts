import { z } from "zod";

export const sendMessageSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  senderType: z.enum(["CUSTOMER", "AGENT", "BOT", "SYSTEM"]),
  senderId: z.string().nullable().optional(),
  content: z.string().min(1, "Message content cannot be empty").max(4000),
  mediaUrl: z.string().url().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const updateSessionStatusSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  status: z.enum(["BOT", "QUEUED", "ACTIVE", "RESOLVED", "CLOSED"]),
});

export const sendAgentMessageSchema = z.object({
  sessionId: z.string().trim().min(1, "Session ID is required"),
  content: z
    .string()
    .trim()
    .min(1, "Message content cannot be empty")
    .max(4000, "Message content cannot exceed 4000 characters"),
  tempId: z.string().optional(),
});

export const sessionFilterSchema = z.object({
  status: z.enum(["BOT", "QUEUED", "ACTIVE", "RESOLVED", "CLOSED"]).optional(),
  assignedAgentId: z.number().int().positive().nullable().optional(),
  serviceCategory: z.string().optional(),
  search: z.string().trim().max(200).optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export const assignAgentSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  agentId: z.number().int().positive().nullable(),
});

export const customerAccessSchema = z.object({
  token: z.string().min(16, "Invalid session token format"),
});

export type SendMessageSchemaType = z.infer<typeof sendMessageSchema>;
export type UpdateSessionStatusSchemaType = z.infer<typeof updateSessionStatusSchema>;
export type AssignAgentSchemaType = z.infer<typeof assignAgentSchema>;
export type CustomerAccessSchemaType = z.infer<typeof customerAccessSchema>;

