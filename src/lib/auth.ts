import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { env } from "@/lib/env";

export const SESSION_COOKIE_NAME = "auth_session";

function getSessionSecret(): Uint8Array {
  const secret = process.env.SESSION_SECRET || env.SESSION_SECRET;
  const isProd = (process.env.NODE_ENV || env.NODE_ENV) === "production";
  const knownInsecure = [
    "dev-session-secret-change-in-production",
    "tta-crm-super-secret-default-key-32chars",
    "change-this-to-a-secure-random-32-byte-hex-string",
  ];
  if (isProd && (!secret || secret.length < 32 || knownInsecure.includes(secret))) {
    throw new Error("FATAL: Insecure or default SESSION_SECRET in production.");
  }
  return new TextEncoder().encode(
    secret || "tta-crm-super-secret-default-key-32chars"
  );
}

export interface SessionPayload {
  userId: number;
  username: string;
  role?: string;
}

/**
 * Hash plain text password using Node native scrypt
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

/**
 * Verify plain text password against scrypt or legacy bcrypt ($2y$, $2a$, $2b$) hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) return false;

  if (hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$")) {
    try {
      const normalizedHash = hash.replace(/^\$2y\$/, "$2a$");
      return await bcrypt.compare(password, normalizedHash);
    } catch {
      return false;
    }
  }

  const [salt, key] = hash.split(":");
  if (!salt || !key) return false;
  return new Promise((resolve) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      const keyBuffer = Buffer.from(key, "hex");
      if (keyBuffer.length !== derivedKey.length) {
        resolve(false);
        return;
      }
      const match = crypto.timingSafeEqual(keyBuffer, derivedKey);
      resolve(match);
    });
  });
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (typeof payload.userId !== "number" || typeof payload.username !== "string") {
      return null;
    }
    return {
      userId: payload.userId,
      username: payload.username,
      role: typeof payload.role === "string" ? payload.role : undefined,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string): Promise<void> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export async function clearSessionCookie(): Promise<void> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

