import { z } from "zod";

export const whitelistedChannelItemSchema = z.object({
  channelId: z.string().trim().min(1, "Channel ID cannot be empty."),
  alias: z.string().trim().min(1, "Channel alias cannot be empty."),
});

export const updateWebhookSettingsSchema = z
  .object({
    autoReplyEnabled: z.boolean(),
    openingMessageTemplate: z
      .string()
      .trim()
      .min(1, "Opening message cannot be empty.")
      .max(2000, "Opening message cannot exceed 2000 characters."),
    followUpTemplateId: z.string().trim().max(120).optional().default(""),
    whitelistedChannelIds: z.array(z.string().trim().min(1)).max(50).optional(),
    whitelistedChannels: z.array(whitelistedChannelItemSchema).max(50).optional(),
  })
  .refine(
    (data) => {
      const count =
        (data.whitelistedChannels?.length ?? 0) ||
        (data.whitelistedChannelIds?.length ?? 0);
      return !data.autoReplyEnabled || count > 0;
    },
    {
      message: "At least one whitelisted WhatsApp Channel is required to enable Auto-Reply.",
      path: ["whitelistedChannels"],
    }
  );

export type UpdateWebhookSettingsInput = z.infer<typeof updateWebhookSettingsSchema>;


