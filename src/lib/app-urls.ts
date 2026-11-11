/**
 * Public base URLs for the two audiences served by the same app:
 * - APP_URL           internal CRM for agents/admins (e.g. https://crm.tongtji.com)
 * - CUSTOMER_APP_URL  customer web chat / inbound entry (e.g. https://chat.tongtji.com)
 *
 * When CUSTOMER_APP_URL is unset (or points at the same host), everything is
 * served on APP_URL and host-based routing is disabled.
 *
 * Reads process.env directly (no env.ts import) so it is safe in proxy.ts and tests.
 */

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function hostOf(url: string | undefined | null): string | null {
  if (!url || !url.trim()) return null;
  try {
    return new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function getAppBaseUrl(): string {
  return stripTrailingSlash(process.env.APP_URL || "http://localhost:3000");
}

/** Internal CRM hostname (lower-case, no port). */
export function getAppHost(): string | null {
  return hostOf(getAppBaseUrl());
}

/**
 * Customer hostname, or null when the separate customer domain is not
 * configured (feature off).
 */
export function getCustomerHost(): string | null {
  const customerHost = hostOf(process.env.CUSTOMER_APP_URL);
  if (!customerHost) return null;
  if (customerHost === getAppHost()) return null;
  return customerHost;
}

/** Base URL customers should see (falls back to APP_URL). */
export function getCustomerBaseUrl(): string {
  const configured = process.env.CUSTOMER_APP_URL;
  if (configured && hostOf(configured)) return stripTrailingSlash(configured);
  return getAppBaseUrl();
}

/** Absolute link to a customer's personal web-chat room. */
export function buildCustomerChatUrl(sessionToken: string): string {
  return `${getCustomerBaseUrl()}/c/${encodeURIComponent(sessionToken)}`;
}
