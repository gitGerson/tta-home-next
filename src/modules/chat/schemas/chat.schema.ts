import { z } from "zod";

export const openDirectConversationSchema = z.object({
  peerUserId: z.coerce.number().int().positive(),
});

export const conversationIdSchema = z.object({
  conversationId: z.string().min(1).max(64),
});

export const listMessagesSchema = z.object({
  conversationId: z.string().min(1).max(64),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().min(1).max(64).optional(),
});

export const sendMessageFieldsSchema = z.object({
  conversationId: z.string().min(1).max(64),
  content: z.string().trim().max(12000).default(""),
  replyToId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
});

export const typingSchema = z.object({
  conversationId: z.string().min(1).max(64),
  isTyping: z.boolean(),
});

export const searchUsersSchema = z.object({
  query: z.string().trim().max(100).optional(),
});
