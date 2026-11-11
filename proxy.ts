import { NextResponse, type NextRequest } from "next/server";
import { getCustomerBaseUrl, getCustomerHost } from "@/lib/app-urls";
import { decideHostRouting, normalizeHost } from "@/lib/host-routing";

/**
 * Separates the customer domain (CUSTOMER_APP_URL, e.g. chat.tongtji.com) from
 * the internal CRM domain (APP_URL). See src/lib/host-routing.ts for rules.
 * No-op when CUSTOMER_APP_URL is not configured.
 *
 * Not a security boundary on its own — every page/action/route still performs
 * its own authentication and authorization.
 */
export function proxy(request: NextRequest) {
  const decision = decideHostRouting({
    requestHost: normalizeHost(request.headers.get("x-forwarded-host") || request.headers.get("host")),
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    customerHost: getCustomerHost(),
    customerBaseUrl: getCustomerBaseUrl(),
  });

  if (decision.action === "redirect") {
    return NextResponse.redirect(decision.location, 308);
  }
  if (decision.action === "not_found") {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Run on everything except:
     * - /api/conversations/upload (Proxy buffers request bodies up to 10 MB;
     *   uploads can exceed that — the route authorizes by session/room token itself)
     * - /ws (WebSocket upgrades are handled by server.mjs before Next.js)
     */
    "/((?!api/conversations/upload|ws).*)",
  ],
};
