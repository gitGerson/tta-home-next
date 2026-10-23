import "dotenv/config";
import { WebSocketServer, WebSocket } from "ws";
import { env } from "../../src/lib/env";
import {
  type ClientMessage,
  type ServerMessage,
  type RealtimeEvent,
} from "../../src/realtime/contracts";

const port = env.WS_PORT;
const host = env.WS_HOST;

const wss = new WebSocketServer({ port, host });

console.log(`[WebSocket Gateway] Server listening on ${host}:${port}`);

// Scope -> Set of WebSockets
const topicSubscriptions = new Map<string, Set<WebSocket>>();
// WebSocket -> Set of Scopes
const socketSubscriptions = new Map<WebSocket, Set<string>>();

wss.on("connection", (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`[WebSocket Gateway] Client connected from ${clientIp}`);

  socketSubscriptions.set(ws, new Set());

  ws.on("message", (raw) => {
    try {
      const msg: ClientMessage = JSON.parse(raw.toString());

      if (msg.action === "subscribe") {
        const { scope } = msg;
        // In production: perform scope authorization check here before subscribing
        if (!topicSubscriptions.has(scope)) {
          topicSubscriptions.set(scope, new Set());
        }
        topicSubscriptions.get(scope)!.add(ws);
        socketSubscriptions.get(ws)!.add(scope);

        const reply: ServerMessage = { type: "subscribed", scope };
        ws.send(JSON.stringify(reply));
      } else if (msg.action === "unsubscribe") {
        const { scope } = msg;
        topicSubscriptions.get(scope)?.delete(ws);
        socketSubscriptions.get(ws)?.delete(scope);

        const reply: ServerMessage = { type: "unsubscribed", scope };
        ws.send(JSON.stringify(reply));
      } else if (msg.action === "ping") {
        const reply: ServerMessage = { type: "pong" };
        ws.send(JSON.stringify(reply));
      }
    } catch (err) {
      console.error("[WebSocket Gateway] Malformed client message:", err);
      const errReply: ServerMessage = {
        type: "error",
        message: "Invalid message payload",
      };
      ws.send(JSON.stringify(errReply));
    }
  });

  ws.on("close", () => {
    console.log(`[WebSocket Gateway] Client disconnected`);
    const scopes = socketSubscriptions.get(ws);
    if (scopes) {
      for (const scope of scopes) {
        topicSubscriptions.get(scope)?.delete(ws);
      }
    }
    socketSubscriptions.delete(ws);
  });

  ws.on("error", (err) => {
    console.error("[WebSocket Gateway] Client error:", err);
  });
});

/**
 * Server-side broadcast helper to publish an event to all clients subscribed to its scope
 */
export function broadcastRealtimeEvent<T>(event: RealtimeEvent<T>): void {
  const subscribers = topicSubscriptions.get(event.scope);
  if (!subscribers || subscribers.size === 0) {
    return;
  }

  const message: ServerMessage<T> = {
    type: "event",
    event,
  };
  const payloadStr = JSON.stringify(message);

  for (const client of subscribers) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payloadStr);
    }
  }
}

