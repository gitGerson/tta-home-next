import { z } from "zod";

export const whatsappChannelSchema = z.enum(["wa", "wa_cloud", "whatsapp"]);

export const sendMessagePayloadSchema = z.object({
  room_id: z.string().trim().min(1),
  type: z.literal("text"),
  text: z.string().trim().min(1),
});

export const sendTemplateMessagePayloadSchema = z.object({
  toNumber: z.string().trim().min(1),
  toName: z.string().trim().min(1),
  messageTemplateId: z.string().trim().min(1),
  channelIntegrationId: z.string().trim().min(1),
  languageCode: z.string().trim().min(1).default("id"),
  bodyParams: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        value: z.string().trim().min(1),
        valueText: z.string().trim().min(1),
      })
    )
    .min(1),
});

export const qontakWebhookPayloadSchema = z.record(z.string(), z.unknown());

