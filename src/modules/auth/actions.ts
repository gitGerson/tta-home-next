"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { loginSchema } from "@/modules/auth/schemas/auth.schema";
import { authService } from "@/modules/auth/services/auth.service";
import { createSessionToken, setSessionCookie, clearSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/infrastructure/redis/rate-limiter";
import type { ActionResponse } from "@/modules/auth/types";

export async function loginAction(
  _prevState: ActionResponse | null,
  formData: FormData
): Promise<ActionResponse> {
  const headerList = await headers();
  const clientIp = getClientIp(headerList);

  // Rate limit: 5 attempts per 5 minutes per IP
  const rateLimit = await checkRateLimit({
    key: `login:${clientIp}`,
    limit: 5,
    windowSeconds: 300,
  });

  if (!rateLimit.success) {
    return {
      success: false,
      message: `Terlalu banyak percobaan login. Silakan coba lagi dalam ${rateLimit.resetSeconds} detik.`,
    };
  }

  const rawData = {
    username: formData.get("username"),
    password: formData.get("password"),
  };

  const parsed = loginSchema.safeParse(rawData);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const { user, tokenVersion } = await authService.authenticate(parsed.data);
    const token = await createSessionToken({
      userId: user.id,
      username: user.username,
      tv: tokenVersion,
    });
    await setSessionCookie(token);
    revalidatePath("/");
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Login failed. Please check your credentials.",
    };
  }

  const callbackUrl = (formData.get("callbackUrl") as string) || "";
  const targetUrl =
    callbackUrl.startsWith("/") && !callbackUrl.startsWith("//") ? callbackUrl : "/";
  redirect(targetUrl);
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  revalidatePath("/");
  redirect("/login");
}

