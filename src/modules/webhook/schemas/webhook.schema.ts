import { z } from "zod";

export const updateWebhookSettingsSchema = z
  .object({
    autoReplyEnabled: z.boolean(),
    openingMessageTemplate: z
      .string()
      .trim()
      .min(1, "Opening message cannot be empty.")
      .max(2000, "Opening message cannot exceed 2000 characters."),
    whitelistedChannelIds: z.array(z.string().trim().min(1)).max(50),
  })
  .refine(
    (data) => !data.autoReplyEnabled || data.whitelistedChannelIds.length > 0,
    {
      message: "At least one whitelisted WhatsApp Channel ID is required to enable Auto-Reply.",
      path: ["whitelistedChannelIds"],
    }
  );

export type UpdateWebhookSettingsInput = z.infer<typeof updateWebhookSettingsSchema>;


