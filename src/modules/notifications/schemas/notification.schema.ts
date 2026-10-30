import { z } from "zod";

export const registerDeviceTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(8, "Device token must be at least 8 characters")
    .max(512, "Device token cannot exceed 512 characters"),
  platform: z.enum(["web", "pwa"]).default("web"),
  userAgent: z.string().trim().max(500).optional(),
});

export type RegisterDeviceTokenInput = z.infer<typeof registerDeviceTokenSchema>;

export const unregisterDeviceTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(8, "Device token must be at least 8 characters")
    .max(512, "Device token cannot exceed 512 characters"),
});

export type UnregisterDeviceTokenInput = z.infer<typeof unregisterDeviceTokenSchema>;

export const dispatchNotificationPayloadSchema = z.object({
  recipientUserId: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(2000),
  deepLink: z.string().trim().max(500).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type DispatchNotificationPayload = z.infer<
  typeof dispatchNotificationPayloadSchema
>;

