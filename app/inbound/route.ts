import { NextRequest, NextResponse } from "next/server";
import { conversationService } from "@/modules/conversations/services/conversation.service";

export async function GET(request: NextRequest) {
  const referer = request.headers.get("referer");
  const searchParams = request.nextUrl.searchParams;
  const source = searchParams.get("ref") || searchParams.get("source") || null;

  const cookieStore = request.cookies;
  const existingVisitorToken = cookieStore.get("tta_inbound_token")?.value || null;

  const { sessionToken, visitorToken } =
    await conversationService.resolveOrCreateInboundVisitorRoom({
      visitorToken: existingVisitorToken,
      referrer: referer,
      source,
    });

  const redirectUrl = new URL(`/c/${sessionToken}`, request.url);
  const response = NextResponse.redirect(redirectUrl, 307);

  response.cookies.set({
    name: "tta_inbound_token",
    value: visitorToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  });

  return response;
}

