import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import {
  canRunRoomCreatedTest,
  captureRequests,
  hideSecrets,
  resolveWebhookUrl,
} from "../scripts/lib/qontak-diagnostics";

test("Qontak diagnostics: keeps the raw response and hides only our own tokens", () => {
  const raw = '{"status":"error",  "error":{"code":422,"messages":["Room expired"]},"phone":"6281234567890"}';
  assert.equal(hideSecrets(raw, ["my-token", ""]), raw);
  assert.equal(hideSecrets("a my/token b my%2Ftoken", ["my/token"]), "a [hidden] b [hidden]");
});

test("Qontak diagnostics: records the app's real send and resolve requests", async (t) => {
  const server = createServer((req, res) => {
    req.resume();
    const isResolvePost = req.method === "POST" && req.url?.endsWith("/resolve");
    res
      .writeHead(isResolvePost ? 405 : 200, {
        "Content-Type": "application/json",
        "X-Request-Id": "req-1",
      })
      .end(JSON.stringify({ status: isResolvePost ? "error" : "success", data: { id: "message-1" } }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/open`;
  process.env.QONTAK_ACCESS_TOKEN = "dummy-token";
  process.env.QONTAK_API_BASE_URL = base;
  const { resolveQontakRoom, sendWhatsAppMessage } = await import("../src/integrations/qontak/adapter");
  const originalFetch = globalThis.fetch;

  const sent = await captureRequests(() =>
    sendWhatsAppMessage({ room_id: "room-1", type: "text", text: "Hi" }, "wa_cloud")
  );
  assert.equal(sent.value?.status, "accepted");
  assert.equal(sent.requests.length, 1);
  assert.equal(sent.requests[0].url, `${base}/v1/messages/wa_cloud`);
  assert.equal(sent.requests[0].requestId, "req-1");
  assert.match(sent.requests[0].body ?? "", /message-1/);

  const resolved = await captureRequests(() => resolveQontakRoom("room-1"));
  assert.equal(resolved.value?.success, true);
  assert.deepEqual(
    resolved.requests.map(({ method, url, status }) => [method, url, status]),
    [
      ["POST", `${base}/v1/rooms/room-1/resolve`, 405],
      ["PUT", `${base}/v1/rooms/room-1/resolve`, 200],
    ]
  );

  const invalid = await captureRequests(() =>
    sendWhatsAppMessage({ room_id: "room-1", type: "text", text: "Hi" }, "sms")
  );
  assert.match(invalid.error ?? "", /Unsupported/);
  assert.equal(invalid.requests.length, 0);
  assert.equal(globalThis.fetch, originalFetch);
});

test("Qontak diagnostics: records connection errors and timeouts", async (t) => {
  const server = createServer(() => {});
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  t.after(() => server.closeAllConnections());

  const timedOut = await captureRequests(() => fetch(base, { signal: AbortSignal.timeout(100) }));
  assert.equal(timedOut.requests[0].error, "Request timed out");

  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  const refused = await captureRequests(() => fetch(base));
  assert.match(refused.requests[0].error ?? "", /ECONNREFUSED/);
  assert.equal(refused.requests[0].status, undefined);
});

test("Qontak diagnostics: builds safe webhook URLs", () => {
  const expected = "https://crm.example.com/api/webhooks/qontak";
  assert.equal(resolveWebhookUrl("https://crm.example.com/").toString(), expected);
  assert.equal(resolveWebhookUrl(`${expected}?token=x#y`).toString(), expected);
  assert.equal(
    resolveWebhookUrl("http://localhost:3000").toString(),
    "http://localhost:3000/api/webhooks/qontak"
  );
  assert.throws(() => resolveWebhookUrl("http://crm.example.com"), /HTTPS/);
  assert.throws(() => resolveWebhookUrl("https://user:pass@crm.example.com"), /credentials/);
});

test("Qontak diagnostics: room_created test is limited to local environments", () => {
  const local = new URL("http://localhost:3000");
  const env = { APP_ENV: "local", APP_URL: "http://localhost:3000", NODE_ENV: "development" };

  assert.equal(canRunRoomCreatedTest(local, env), true);
  assert.equal(canRunRoomCreatedTest(new URL("https://crm.example.com"), env), false);
  assert.equal(canRunRoomCreatedTest(local, { ...env, APP_URL: "https://crm.example.com" }), false);
  assert.equal(canRunRoomCreatedTest(local, { ...env, APP_URL: undefined }), false);
  assert.equal(canRunRoomCreatedTest(local, { ...env, APP_ENV: "production" }), false);
  assert.equal(canRunRoomCreatedTest(local, { ...env, APP_ENV: undefined }), false);
  assert.equal(canRunRoomCreatedTest(local, { ...env, NODE_ENV: "production" }), false);
});
