import { NextRequest, NextResponse } from "next/server";
import {
  conversationService,
  INBOUND_VISITOR_COOKIE,
} from "@/modules/conversations/services/conversation.service";

/**
 * Website entry point for web chat.
 *
 * GET must never write to the database: bots, crawlers, link previews
 * (WhatsApp/Facebook unfurl) and browser prefetch all issue GETs.
 * - Returning visitor (cookie maps to a room) -> straight to their chat.
 * - New visitor -> /inbound/start, where a human clicks "Mulai Chat"
 *   (Turnstile + rate limit) to create the room via a Server Action.
 */
export async function GET(request: NextRequest) {
  const visitorToken = request.cookies.get(INBOUND_VISITOR_COOKIE)?.value || null;
  const sessionToken = await conversationService.findInboundVisitorRoom(visitorToken);

  if (sessionToken) {
    return NextResponse.redirect(new URL(`/c/${sessionToken}`, request.url), 307);
  }

  const startUrl = new URL("/inbound/start", request.url);
  const ref = request.nextUrl.searchParams.get("ref") || request.nextUrl.searchParams.get("source");
  if (ref) startUrl.searchParams.set("ref", ref.slice(0, 120));
  return NextResponse.redirect(startUrl, 307);
}
