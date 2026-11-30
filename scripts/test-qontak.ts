/**
 * Qontak tests that print the endpoint, duration and raw response.
 * Only our own tokens are hidden, so responses may contain customer data.
 *
 *   pnpm qontak:webhook:test              Calls this CRM's webhook route (no DB writes)
 *   pnpm qontak:send:test --room-id <id> --channel <wa|whatsapp|wa_cloud> [--text "..."]
 *                                         Sends a REAL message via sendWhatsAppMessage()
 *   pnpm qontak:resolve:test --room-id <id>
 *                                         REALLY resolves the room via resolveQontakRoom()
 *
 * Webhook options:
 *   pnpm qontak:webhook:test --url https://crm.example.com
 *   pnpm qontak:webhook:test --room-created --channel-id <id>   Local only, writes CRM data
 *
 * Exits 1 when a call does not give the expected result.
 */
import { parseArgs } from "node:util";
import { config } from "dotenv";
import {
  canRunRoomCreatedTest,
  captureRequests,
  hideSecrets,
  resolveWebhookUrl,
  type HttpResult,
} from "./lib/qontak-diagnostics";

// Same precedence as the app: .env.local wins over .env
config({ path: [".env.local", ".env"], quiet: true });

const TIMEOUT_MS = 15_000;
const LINE = "=".repeat(72);
const secrets = [
  process.env.QONTAK_ACCESS_TOKEN,
  process.env.QONTAK_API_TOKEN,
  process.env.QONTAK_WEBHOOK_TOKEN,
]
  .map((value) => value?.trim() ?? "")
  .filter(Boolean);

function printHeader(title: string, details: Record<string, string> = {}) {
  const now = new Date();
  const wib = now.toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" });
  console.log(`${LINE}\n${title}\n${LINE}`);
  console.log(`Time       : ${wib} WIB (${now.toISOString()})`);
  for (const [label, value] of Object.entries(details)) {
    console.log(`${label.padEnd(11)}: ${value}`);
  }
}

/** `endpoint` is the URL to display; it must never contain the webhook token. */
function printResponse(title: string, endpoint: string, result: HttpResult) {
  console.log(`\n--- ${title}`);
  console.log(`Endpoint   : ${result.method} ${endpoint}`);
  console.log(`Duration   : ${result.durationMs} ms`);
  if (result.status !== undefined) {
    console.log(`HTTP status: ${result.status} ${result.statusText ?? ""}`.trimEnd());
  }
  if (result.requestId) console.log(`Request ID : ${result.requestId}`);
  if (result.serverDate) console.log(`Server time: ${result.serverDate}`);
  if (result.error) console.log(`Error      : ${hideSecrets(result.error, secrets)}`);
  if (result.body !== undefined) {
    console.log("Raw response:");
    console.log(hideSecrets(result.body, secrets) || "(empty)");
  }
}

function printRequests(requests: HttpResult[], error?: string) {
  if (requests.length === 0) throw new Error(`No request was sent. ${error ?? ""}`.trim());
  requests.forEach((request, index) =>
    printResponse(
      `Request ${index + 1} of ${requests.length}`,
      hideSecrets(request.url, secrets),
      request
    )
  );
}

function requireOption(value: string | undefined, usage: string): string {
  const trimmed = value?.trim();
  if (!trimmed) throw new Error(`Missing option. Usage: ${usage}`);
  return trimmed;
}

async function testSend(options: { roomId?: string; channel?: string; text?: string }) {
  const usage = "pnpm qontak:send:test --room-id <id> --channel <wa|whatsapp|wa_cloud>";
  const roomId = requireOption(options.roomId, usage);
  const channel = requireOption(options.channel, usage);
  const text = options.text ?? "Test message from Tong Tji CRM";
  // Imported here so the env files are loaded before src/lib/env.ts validates them
  const { sendWhatsAppMessage } = await import("../src/integrations/qontak/adapter");

  printHeader("QONTAK SEND MESSAGE TEST", {
    "Room ID": roomId,
    Channel: channel,
    Text: hideSecrets(text, secrets),
  });

  const { value, error, requests } = await captureRequests(() =>
    sendWhatsAppMessage({ room_id: roomId, type: "text", text }, channel)
  );
  printRequests(requests, error);
  if (value?.status !== "accepted") process.exitCode = 1;
}

async function testResolve(options: { roomId?: string }) {
  const roomId = requireOption(options.roomId, "pnpm qontak:resolve:test --room-id <id>");
  const { resolveQontakRoom } = await import("../src/integrations/qontak/adapter");

  printHeader("QONTAK RESOLVE ROOM TEST", { "Room ID": roomId });

  const { value, error, requests } = await captureRequests(() => resolveQontakRoom(roomId));
  printRequests(requests, error);
  if (!value?.success) process.exitCode = 1;
}

async function testWebhook(options: { url?: string; roomCreated: boolean; channelId?: string }) {
  const target = resolveWebhookUrl(options.url ?? process.env.APP_URL ?? "http://localhost:3000");
  const endpoint = target.toString();
  const token = process.env.QONTAK_WEBHOOK_TOKEN?.trim() ?? "";

  if (options.roomCreated) {
    if (!options.channelId) throw new Error("--room-created also needs --channel-id <whitelisted id>.");
    if (!canRunRoomCreatedTest(target, process.env)) {
      throw new Error(
        "--room-created writes CRM data and only runs locally: the target and APP_URL must be localhost, " +
          "APP_ENV must be local/dev/development, and NODE_ENV must not be production."
      );
    }
  }

  printHeader("CRM WEBHOOK TEST");

  /** Prints the response and returns whether it matched; a mismatch sets exit code 1. */
  const send = async (
    title: string,
    body: unknown,
    callbackToken: string,
    expectedStatus: number,
    expectedBodyStatus?: string
  ) => {
    const url = new URL(target);
    if (callbackToken) url.searchParams.set("token", callbackToken);
    const { requests } = await captureRequests(() =>
      fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    );
    const result = requests[0];
    printResponse(title, endpoint, result);

    let bodyStatus: unknown;
    try {
      bodyStatus = JSON.parse(result.body ?? "")?.status;
    } catch {
      // Not JSON: cannot match an expected body status
    }
    const matched =
      !result.error &&
      result.status === expectedStatus &&
      (!expectedBodyStatus || bodyStatus === expectedBodyStatus);
    if (!matched) process.exitCode = 1;
    return matched;
  };

  const ping = { verify_info: "qontak-webhook-test" };
  const verified = await send("1. Verification request", ping, token, 200, "verified");

  if (token) {
    // Still only a verification ping, so nothing is written even if it is accepted
    await send("2. Request with a wrong token", ping, "wrong-token-for-test", 403);
  } else {
    console.log("\n--- 2. Request with a wrong token");
    console.log("Skipped    : QONTAK_WEBHOOK_TOKEN is not configured.");
  }

  if (options.roomCreated && verified) {
    console.log("\nWARNING: this creates local CRM records. If auto-reply is on, the app also calls Qontak");
    console.log("         using a fake room ID.");
    const now = new Date().toISOString();
    const event = {
      data_event: "room_created",
      id: `test-room-${Date.now()}`,
      organization_id: "test-org",
      channel: "wa_cloud",
      channel_integration_id: options.channelId,
      account_uniq_id: "test-customer-001",
      name: "Test Customer",
      created_at: now,
      updated_at: now,
    };
    if (await send("3. room_created event", event, token, 200, "accepted")) {
      await send("4. Same room_created event again", event, token, 200, "duplicate");
    }
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      url: { type: "string" },
      "room-created": { type: "boolean", default: false },
      "channel-id": { type: "string" },
      "room-id": { type: "string" },
      channel: { type: "string" },
      text: { type: "string" },
    },
  });

  if (positionals[0] === "send") {
    return testSend({ roomId: values["room-id"], channel: values.channel, text: values.text });
  }
  if (positionals[0] === "resolve") return testResolve({ roomId: values["room-id"] });
  if (positionals[0] === "webhook") {
    return testWebhook({
      url: values.url,
      roomCreated: values["room-created"],
      channelId: values["channel-id"],
    });
  }
  throw new Error("Usage: tsx scripts/test-qontak.ts <webhook|send|resolve>");
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`\nTest could not run: ${hideSecrets(message, secrets)}`);
  process.exitCode = 1;
});
