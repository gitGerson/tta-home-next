import { z } from "zod";

export const fcmSendSuccessSchema = z.object({
  name: z.string(),
});

export const fcmErrorDetailSchema = z.object({
  "@type": z.string().optional(),
  errorCode: z.string().optional(),
});

export const fcmErrorResponseSchema = z.object({
  error: z.object({
    code: z.number().optional(),
    message: z.string().optional(),
    status: z.string().optional(),
    details: z.array(fcmErrorDetailSchema).optional(),
  }),
});

export const googleOAuthTokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number().default(3600),
  token_type: z.string().optional(),
});

