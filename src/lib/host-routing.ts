/**
 * Host-based routing between the internal CRM domain and the customer domain.
 * Pure function (no Next.js imports) so it can be unit-tested; wired by /proxy.ts.
 *
 * - Customer host (e.g. chat.tongtji.com): only customer surfaces; all else 404.
 * - CRM host (e.g. crm.tongtji.com): customer surfaces redirect (308) to the
 *   customer host so old WhatsApp links keep working and customers never stay
 *   on the CRM domain.
 * - Feature off (no separate customer host configured): pass-through.
 */

export type HostRoutingDecision =
  | { action: "next" }
  | { action: "not_found" }
  | { action: "redirect"; location: string };

/** Agent-PWA files never served on the customer domain (checked before the allowlist). */
const CUSTOMER_BLOCKED_PATTERNS: RegExp[] = [/^\/favicon\/site\.webmanifest$/];

/** Paths customers may reach on the customer domain. */
const CUSTOMER_ALLOWED_PATTERNS: RegExp[] = [
  /^\/c\/[^/]+\/?$/, // personal web-chat room (page + its Server Actions)
  /^\/inbound\/?$/, // website entry
  /^\/inbound\/start\/?$/, // human start page (Turnstile)
  /^\/api\/conversations\/media\/preview\/?$/, // authorized media (room token)
  /^\/api\/conversations\/upload\/?$/, // customer uploads (room token)
  /^\/api\/chatbot\/media\/?$/, // chatbot node images (chatbot/images/*)
  /^\/_next\//, // framework assets
  /^\/favicon\//,
  /^\/assets\//,
  /^\/robots\.txt$/,
  /^\/favicon\.ico$/,
];

/** Customer surfaces that must live on the customer domain. */
const CUSTOMER_SURFACE_PATTERNS: RegExp[] = [/^\/c\/[^/]+\/?$/, /^\/inbound\/?$/, /^\/inbound\/start\/?$/];

/** Normalize a Host / X-Forwarded-Host value: first entry, lower-case, no port. */
export function normalizeHost(value: string | null | undefined): string | null {
  if (!value) return null;
  const first = value.split(",")[0].trim().toLowerCase();
  if (!first) return null;
  // IPv6 literal "[::1]:3000"
  if (first.startsWith("[")) {
    const end = first.indexOf("]");
    return end > 0 ? first.slice(1, end) : first;
  }
  return first.split(":")[0];
}

export function decideHostRouting(params: {
  requestHost: string | null;
  pathname: string;
  search: string;
  customerHost: string | null;
  customerBaseUrl: string;
}): HostRoutingDecision {
  const { requestHost, pathname, search, customerHost, customerBaseUrl } = params;

  // Feature off, or host unknown: do nothing
  if (!customerHost || !requestHost) return { action: "next" };

  if (requestHost === customerHost) {
    if (CUSTOMER_BLOCKED_PATTERNS.some((re) => re.test(pathname))) {
      return { action: "not_found" };
    }
    return CUSTOMER_ALLOWED_PATTERNS.some((re) => re.test(pathname))
      ? { action: "next" }
      : { action: "not_found" };
  }

  // Any other host (the CRM domain): move customer surfaces to the customer domain
  if (CUSTOMER_SURFACE_PATTERNS.some((re) => re.test(pathname))) {
    return { action: "redirect", location: `${customerBaseUrl}${pathname}${search}` };
  }

  return { action: "next" };
}
