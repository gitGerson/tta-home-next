import { z } from "zod";

export const whatsappChannelSchema = z.enum(["wa", "wa_cloud", "whatsapp"]);

export const sendMessagePayloadSchema = z.object({
  room_id: z.string().trim().min(1),
  type: z.literal("text"),
  text: z.string().trim().min(1),
});

export const qontakWebhookPayloadSchema = z.record(z.string(), z.unknown());

