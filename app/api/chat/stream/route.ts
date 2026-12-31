import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { subscribeUserChatEvents } from "@/modules/chat/services/chat-events";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CHAT_READ,
    PERMISSIONS.CHAT_SEND,
  ]);
  if (!allowed) {
    return new Response("Forbidden", { status: 403 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const sendRaw = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      // Tell client the stream is open
      sendRaw(`event: connected\ndata: ${JSON.stringify({ userId: session.userId })}\n\n`);

      const unsubscribe = subscribeUserChatEvents(session.userId, (event) => {
        sendRaw(`event: chat\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        sendRaw(`: keepalive ${Date.now()}\n\n`);
      }, 25000);

      let cleaned = false;
      cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      req.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
