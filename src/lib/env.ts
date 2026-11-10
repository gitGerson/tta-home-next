import { z } from "zod";

const envSchema = z.object({
  // Application
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_NAME: z.string().default("TongTji-CRM"),
  APP_ENV: z.string().default("local"),
  APP_DEBUG: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(true),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(16).default("dev-session-secret-change-in-production"),

  // Database
  DB_CONNECTION: z.string().default("mysql"),
  DB_HOST: z.string().default("127.0.0.1"),
  DB_PORT: z.coerce.number().default(3306),
  DB_DATABASE: z.string().default("tta_crm"),
  DB_USERNAME: z.string().default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_CHARSET: z.string().default("utf8mb4"),
  DATABASE_URL: z.string().default(""),

  // Redis & Queues
  REDIS_CLIENT: z.string().default("ioredis"),
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional().default(""),
  REDIS_DB: z.coerce.number().default(0),
  REDIS_PREFIX: z.string().default("ttacrm:cache:"),
  QUEUE_REDIS_PREFIX: z.string().default("ttacrm:queue:"),
  QUEUE_CONCURRENCY: z.coerce.number().default(5),

  // S3 / MinIO Storage
  AWS_ACCESS_KEY_ID: z.string().optional().default(""),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(""),
  AWS_DEFAULT_REGION: z.string().default("us-east-1"),
  AWS_BUCKET: z.string().default("tta-crm-attachments"),
  AWS_ENDPOINT: z.string().optional().default("http://127.0.0.1:9000"),
  AWS_USE_PATH_STYLE_ENDPOINT: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(true),
  AWS_URL: z.string().optional().default(""),
  NEXT_PUBLIC_CDN_URL: z.string().optional().default(""),

  // WebSocket (Unified single-port on /ws)
  WS_HOST: z.string().default("0.0.0.0"),
  WS_PORT: z.coerce.number().default(3000),
  NEXT_PUBLIC_WS_URL: z.string().optional().default(""),

  // LDAP Configuration
  LDAP_CONNECTION: z.string().default("default"),
  LDAP_LOGGING: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(true),
  LDAP_CACHE: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  LDAP_HOST: z.string().default("127.0.0.1"),
  LDAP_PORT: z.coerce.number().default(389),
  LDAP_USERNAME: z.string().optional().default(""),
  LDAP_PASSWORD: z.string().optional().default(""),
  LDAP_BASE_DN: z.string().default("dc=local,dc=com"),
  LDAP_TIMEOUT: z.coerce.number().default(5),
  LDAP_SSL: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  LDAP_TLS: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  LDAP_SASL: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  LDAP_REJECT_UNAUTHORIZED: z.preprocess((val) => {
    if (val === undefined || val === "") return true;
    return val === "true" || val === true;
  }, z.boolean()).default(true),

  // Optional External Integrations (validated only when supplied)
  QONTAK_API_BASE_URL: z.string().url().default("https://service-chat.qontak.com/api/open"),
  QONTAK_ACCESS_TOKEN: z.string().optional().default(""),
  QONTAK_WEBHOOK_TOKEN: z.string().optional().default(""),
  QONTAK_API_TOKEN: z.string().optional(),
  // HOME Work Order integration is out of MVP: off unless explicitly enabled
  HOME_INTEGRATION_ENABLED: z.preprocess((val) => val === "true" || val === true, z.boolean()).default(false),
  HOME_API_BASE_URL: z.string().url().optional(),
  HOME_API_TOKEN: z.string().optional(),

  // Firebase Cloud Messaging (FCM Push Notifications - Server & Client Optional)
  FIREBASE_PROJECT_ID: z.string().optional().default(""),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(""),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().optional().default(""),
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: z.string().optional().default(""),
  NEXT_PUBLIC_FIREBASE_APP_ID: z.string().optional().default(""),
  NEXT_PUBLIC_FIREBASE_VAPID_KEY: z.string().optional().default(""),

  // Client IP resolution (Cloudflare -> Nginx -> Node). Forwarded client-IP
  // headers are trusted only when the TCP peer is one of these proxies.
  TRUSTED_PROXY_IPS: z.string().default("127.0.0.1,::1"),
  CLIENT_IP_HEADER: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "CLIENT_IP_HEADER must be a header name")
    .default("x-real-ip"),

  // Cloudflare Turnstile (Captcha)
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(""),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),
}).superRefine((data, ctx) => {
  if (data.NODE_ENV === "production") {
    const knownInsecure = [
      "dev-session-secret-change-in-production",
      "tta-crm-super-secret-default-key-32chars",
      "change-this-to-a-secure-random-32-byte-hex-string",
    ];
    if (data.SESSION_SECRET.length < 32 || knownInsecure.includes(data.SESSION_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SESSION_SECRET"],
        message: "SESSION_SECRET must be at least 32 characters long and cannot be a default placeholder in production.",
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

function getValidatedEnv(): Env {
  // If DATABASE_URL is not explicitly set, assemble it from DB_* variables
  if (!process.env.DATABASE_URL || process.env.DATABASE_URL.trim().length === 0) {
    const user = encodeURIComponent(process.env.DB_USERNAME || "root");
    const pass = process.env.DB_PASSWORD ? `:${encodeURIComponent(process.env.DB_PASSWORD)}` : "";
    const host = process.env.DB_HOST || "127.0.0.1";
    const port = process.env.DB_PORT || "3306";
    const database = process.env.DB_DATABASE || "tta_crm";
    const charset = process.env.DB_CHARSET || "utf8mb4";
    process.env.DATABASE_URL = `mysql://${user}${pass}@${host}:${port}/${database}?charset=${charset}`;
  }

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("❌ Invalid environment variables:", result.error.format());
    throw new Error("Invalid environment configuration. Please check your .env file.");
  }
  return result.data;
}

export const env = getValidatedEnv();

