import { env } from "@/lib/env";

export interface TurnstileVerifyResult {
  success: boolean;
  message?: string;
  errorCodes?: string[];
  challengeTs?: string;
  hostname?: string;
}

export const turnstileService = {
  getSiteKey(): string {
    return (
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
      env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
      ""
    ).trim();
  },

  getSecretKey(): string {
    return (
      process.env.TURNSTILE_SECRET_KEY ||
      env.TURNSTILE_SECRET_KEY ||
      ""
    ).trim();
  },

  isConfigured(): boolean {
    const siteKey = this.getSiteKey();
    const secretKey = this.getSecretKey();
    return Boolean(siteKey && secretKey);
  },

  /**
   * Verify Turnstile token with Cloudflare API.
   * If secret key is not configured in local/staging development,
   * it allows test tokens or passes with a log warning so developers are not blocked.
   */
  async verifyToken(token: string, remoteIp?: string): Promise<TurnstileVerifyResult> {
    const secretKey = this.getSecretKey();

    if (!token || typeof token !== "string" || token.trim().length === 0) {
      return { success: false, message: "Token verifikasi Captcha diperlukan." };
    }

    // Failsafe for dev/staging when keys haven't been set in .env
    if (!secretKey) {
      if (process.env.NODE_ENV === "production" || env.NODE_ENV === "production") {
        console.error("[Turnstile] TURNSTILE_SECRET_KEY is not configured in production.");
        return {
          success: false,
          message: "Layanan Captcha belum dikonfigurasi di server.",
        };
      }
      console.warn(
        "[Turnstile] TURNSTILE_SECRET_KEY not set in non-production. Permitting token bypass for testing."
      );
      return { success: true };
    }

    try {
      const formData = new URLSearchParams();
      formData.append("secret", secretKey);
      formData.append("response", token.trim());
      if (remoteIp) {
        formData.append("remoteip", remoteIp);
      }

      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: formData,
        headers: {
          "content-type": "application/x-www-form-urlencoded",
        },
      });

      if (!res.ok) {
        console.error(`[Turnstile] HTTP error from siteverify: ${res.status} ${res.statusText}`);
        return {
          success: false,
          message: "Gagal memvalidasi Captcha ke server Cloudflare.",
        };
      }

      const data = (await res.json()) as {
        success: boolean;
        "error-codes"?: string[];
        challenge_ts?: string;
        hostname?: string;
      };

      if (!data.success) {
        console.warn("[Turnstile] Verification failed:", data["error-codes"]);
        return {
          success: false,
          message: "Verifikasi Captcha tidak valid atau telah kadaluarsa. Silakan coba lagi.",
          errorCodes: data["error-codes"],
        };
      }

      return {
        success: true,
        challengeTs: data.challenge_ts,
        hostname: data.hostname,
      };
    } catch (error) {
      console.error("[Turnstile] Network error during verification:", error);
      return {
        success: false,
        message: "Terjadi kesalahan saat memverifikasi Captcha.",
      };
    }
  },
};

