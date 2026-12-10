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

export const sendAgentMessageSchema = z
  .object({
    sessionId: z.string().trim().min(1, "Session ID is required"),
    content: z.string().max(8000, "Message content cannot exceed 8000 characters").default(""),
    mediaUrl: z.string().optional().nullable(),
    metadata: z.record(z.string(), z.unknown()).optional().nullable(),
    tempId: z.string().optional(),
  })
  .refine(
    (data) =>
      data.content.trim().length > 0 ||
      Boolean(data.mediaUrl) ||
      Boolean((data.metadata as Record<string, unknown> | null | undefined)?.attachments) ||
      Boolean((data.metadata as Record<string, unknown> | null | undefined)?.formTemplateId),
    { message: "Message content or attachment is required" }
  );

/**
 * Attachment reference sent by a client. Only the key/url is trusted as a
 * pointer; file name, size and type are re-read from the media_objects row.
 */
export const attachmentRefSchema = z
  .object({
    key: z.string().max(512).optional().nullable(),
    url: z.string().max(2048).optional().nullable(),
    fileName: z.string().max(255).optional().nullable(),
  })
  .passthrough();

/**
 * Customer web-chat message. Metadata is an explicit allow-list: system-only
 * keys (type, senderName, formTemplateId, ticketId, ...) can never be set by a
 * customer.
 */
export const sendCustomerMessageSchema = z.object({
  token: z.string().trim().min(1).max(128),
  content: z.string().max(4000, "Pesan maksimal 4000 karakter.").default(""),
  tempId: z.string().max(64).optional(),
  metadata: z
    .object({
      attachments: z.array(attachmentRefSchema).max(5).optional(),
      flowId: z.string().max(64).optional(),
      sourceNodeId: z.string().max(120).optional(),
      handleId: z.string().max(120).optional(),
      selectedButtonId: z.string().max(120).optional(),
    })
    .strip()
    .nullable()
    .optional(),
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
  token: z.string().trim().min(1, "Invalid session token format").max(128),
});

export const transferSessionSchema = z.object({
  sessionId: z.string().min(1, "Session ID is required"),
  targetAgentId: z.number().int().positive().nullable().optional(),
  serviceCategory: z.enum(["PRODUK", "KULINER"]).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const conversationGroupColorSchema = z.enum([
  "emerald",
  "blue",
  "amber",
  "purple",
  "rose",
  "indigo",
  "teal",
  "slate",
]);

export const assignConversationGroupSchema = z.discriminatedUnion("mode", [
  z.object({
    sessionId: z.string().min(1, "Session ID is required"),
    mode: z.literal("existing"),
    groupId: z.string().min(1, "Please select a group"),
  }),
  z.object({
    sessionId: z.string().min(1, "Session ID is required"),
    mode: z.literal("create"),
    name: z
      .string()
      .trim()
      .min(1, "Group name is required")
      .max(60, "Group name must be at most 60 characters"),
    color: conversationGroupColorSchema,
  }),
  z.object({
    sessionId: z.string().min(1, "Session ID is required"),
    mode: z.literal("remove"),
  }),
]);

export type AssignConversationGroupInput = z.infer<typeof assignConversationGroupSchema>;

export type SendMessageSchemaType = z.infer<typeof sendMessageSchema>;
export type UpdateSessionStatusSchemaType = z.infer<typeof updateSessionStatusSchema>;
export type AssignAgentSchemaType = z.infer<typeof assignAgentSchema>;
export type CustomerAccessSchemaType = z.infer<typeof customerAccessSchema>;
export type TransferSessionSchemaType = z.infer<typeof transferSessionSchema>;

