import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import {
  sendWhatsAppMessage,
  sendWhatsAppTemplateMessage,
  resolveQontakRoom,
} from "../src/integrations/qontak/adapter";
import {
  buildQontakAuthHeaders,
  QontakAdapterError,
} from "../src/integrations/qontak/client";

function verifyHmacHeader(
  req: IncomingMessage,
  expectedClientId: string,
  clientSecret: string
) {
  const dateHeader = req.headers.date;
  assert.equal(typeof dateHeader, "string", "Date header must be present");
  assert.ok(dateHeader && dateHeader.endsWith("GMT"), "Date must be RFC 7231 GMT");

  const requestLine = `${req.method} ${req.url} HTTP/1.1`;
  const signingString = `date: ${dateHeader}\n${requestLine}`;
  const expectedSig = crypto
    .createHmac("sha256", clientSecret)
    .update(signingString)
    .digest("base64");

  assert.equal(
    req.headers.authorization,
    `hmac username="${expectedClientId}", algorithm="hmac-sha256", headers="date request-line", signature="${expectedSig}"`
  );
}

test("Qontak Send Message API signs with HMAC-SHA256, routes exact channel types, and handles responses", async (t) => {
  const savedEnv = {
    QONTAK_CLIENT_ID: process.env.QONTAK_CLIENT_ID,
    QONTAK_CLIENT_SECRET: process.env.QONTAK_CLIENT_SECRET,
    QONTAK_ACCESS_TOKEN: process.env.QONTAK_ACCESS_TOKEN,
    QONTAK_API_BASE_URL: process.env.QONTAK_API_BASE_URL,
  };

  t.after(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  process.env.QONTAK_CLIENT_ID = "test-client-id";
  process.env.QONTAK_CLIENT_SECRET = "test-client-secret";
  delete process.env.QONTAK_ACCESS_TOKEN;

  let status = 201;
  let data: Record<string, unknown> = {
    status: "success",
    data: { id: "message-id" },
  };
  let html = false;
  const paths: string[] = [];

  const mock = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    assert.equal(req.method, "POST");
    verifyHmacHeader(req, "test-client-id", "test-client-secret");
    assert.match(req.headers["content-type"] || "", /^multipart\/form-data; boundary=/);

    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
    }

    const form = await new Request("http://mock", {
      method: "POST",
      headers: req.headers as HeadersInit,
      body: raw,
    }).formData();

    assert.deepEqual(Object.fromEntries(form), {
      room_id: "room-id",
      type: "text",
      text: "Halo 1234",
    });

    paths.push(req.url || "");
    res
      .writeHead(status, {
        "Content-Type": html ? "text/html" : "application/json",
      })
      .end(html ? "<html>Error</html>" : JSON.stringify(data));
  });

  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");

  t.after(async () => {
    mock.closeAllConnections();
    await new Promise((resolve) => mock.close(resolve));
  });

  const addr = mock.address() as AddressInfo;
  process.env.QONTAK_API_BASE_URL = `http://127.0.0.1:${addr.port}/qontak/chat`;

  const body = { room_id: "room-id", type: "text" as const, text: "Halo 1234" };

  for (const channel of ["wa", "whatsapp", "wa_cloud"]) {
    status = channel === "wa_cloud" ? 200 : 201;
    assert.deepEqual(await sendWhatsAppMessage(body, channel), {
      status: "accepted",
      httpCode: status,
      messageId: "message-id",
    });
  }

  assert.deepEqual(paths, [
    "/qontak/chat/v1/messages/whatsapp",
    "/qontak/chat/v1/messages/whatsapp",
    "/qontak/chat/v1/messages/wa_cloud/bot",
  ]);

  await assert.rejects(
    sendWhatsAppMessage(body, "wa_cloud_extra"),
    (error: unknown) => error instanceof QontakAdapterError && error.status === 400
  );
  assert.equal(paths.length, 3);

  data = { status: "error" };
  for (const code of [401, 403, 422, 429, 500]) {
    status = code;
    assert.equal(
      (await sendWhatsAppMessage(body, "wa")).status,
      code >= 500 ? "unknown" : "failed"
    );
  }

  status = 200;
  assert.equal((await sendWhatsAppMessage(body, "wa")).status, "unknown");

  for (const id of ["", "  ", null]) {
    data = { status: "success", data: { id } };
    assert.equal((await sendWhatsAppMessage(body, "wa")).status, "unknown");
  }

  html = true;
  assert.equal((await sendWhatsAppMessage(body, "wa")).status, "unknown");
});

test("Qontak Resolve Room uses PUT with HMAC-SHA256 and falls back to Bearer when only token is set", async (t) => {
  const savedEnv = {
    QONTAK_CLIENT_ID: process.env.QONTAK_CLIENT_ID,
    QONTAK_CLIENT_SECRET: process.env.QONTAK_CLIENT_SECRET,
    QONTAK_ACCESS_TOKEN: process.env.QONTAK_ACCESS_TOKEN,
    QONTAK_API_BASE_URL: process.env.QONTAK_API_BASE_URL,
  };

  t.after(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  process.env.QONTAK_CLIENT_ID = "cid-2";
  process.env.QONTAK_CLIENT_SECRET = "csec-2";
  delete process.env.QONTAK_ACCESS_TOKEN;

  const mock = createServer((req: IncomingMessage, res: ServerResponse) => {
    assert.equal(req.method, "PUT");
    assert.equal(req.url, "/qontak/chat/v1/rooms/room-abc/resolve");
    verifyHmacHeader(req, "cid-2", "csec-2");
    res.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify({ status: "success" })
    );
  });

  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");

  t.after(async () => {
    mock.closeAllConnections();
    await new Promise((resolve) => mock.close(resolve));
  });

  const addr = mock.address() as AddressInfo;
  process.env.QONTAK_API_BASE_URL = `http://127.0.0.1:${addr.port}/qontak/chat`;

  const res = await resolveQontakRoom("room-abc");
  assert.equal(res.success, true);
  assert.equal(res.httpCode, 200);

  // Legacy Bearer fallback when HMAC credentials are absent
  delete process.env.QONTAK_CLIENT_ID;
  delete process.env.QONTAK_CLIENT_SECRET;
  process.env.QONTAK_ACCESS_TOKEN = "legacy-bearer";
  assert.deepEqual(
    buildQontakAuthHeaders("POST", "https://service-chat.qontak.com/api/open/v1/messages/whatsapp"),
    { Authorization: "Bearer legacy-bearer" }
  );
});

test("Qontak Outbound Direct API sends approved template with HMAC-SHA256", async (t) => {
  const savedEnv = {
    QONTAK_CLIENT_ID: process.env.QONTAK_CLIENT_ID,
    QONTAK_CLIENT_SECRET: process.env.QONTAK_CLIENT_SECRET,
    QONTAK_ACCESS_TOKEN: process.env.QONTAK_ACCESS_TOKEN,
    QONTAK_API_BASE_URL: process.env.QONTAK_API_BASE_URL,
  };

  t.after(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  process.env.QONTAK_CLIENT_ID = "cid-tpl";
  process.env.QONTAK_CLIENT_SECRET = "csec-tpl";
  delete process.env.QONTAK_ACCESS_TOKEN;

  let responseStatus = 201;
  let responseBody: Record<string, unknown> = {
    status: "success",
    data: { id: "broadcast-id-1" },
  };
  let receivedBody: Record<string, unknown> | null = null;

  const mock = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/qontak/chat/v1/broadcasts/whatsapp/direct");
    verifyHmacHeader(req, "cid-tpl", "csec-tpl");
    assert.equal(req.headers["content-type"], "application/json");

    let raw = "";
    for await (const chunk of req) raw += chunk;
    receivedBody = JSON.parse(raw) as Record<string, unknown>;

    res
      .writeHead(responseStatus, { "Content-Type": "application/json" })
      .end(JSON.stringify(responseBody));
  });

  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");

  t.after(async () => {
    mock.closeAllConnections();
    await new Promise((resolve) => mock.close(resolve));
  });

  const addr = mock.address() as AddressInfo;
  process.env.QONTAK_API_BASE_URL = `http://127.0.0.1:${addr.port}/qontak/chat`;

  const result = await sendWhatsAppTemplateMessage({
    toNumber: "6281234567890",
    toName: "Budi",
    messageTemplateId: "tpl-uuid-123",
    channelIntegrationId: "chan-uuid-456",
    languageCode: "id",
    bodyParams: [
      { key: "1", value: "link", valueText: "https://chat.tongtji.com/c/HUA1K8" },
    ],
  });

  assert.equal(result.status, "accepted");
  assert.equal(result.httpCode, 201);
  assert.equal(result.messageId, "broadcast-id-1");
  assert.deepEqual(receivedBody, {
    to_number: "6281234567890",
    to_name: "Budi",
    message_template_id: "tpl-uuid-123",
    channel_integration_id: "chan-uuid-456",
    language: { code: "id" },
    parameters: {
      body: [
        {
          key: "1",
          value: "link",
          value_text: "https://chat.tongtji.com/c/HUA1K8",
        },
      ],
    },
  });

  responseStatus = 422;
  responseBody = { status: "error", message: "Template not approved" };
  const errRes = await sendWhatsAppTemplateMessage({
    toNumber: "6281234567890",
    toName: "Budi",
    messageTemplateId: "tpl-uuid-123",
    channelIntegrationId: "chan-uuid-456",
    bodyParams: [
      { key: "1", value: "link", valueText: "https://chat.tongtji.com/c/HUA1K8" },
    ],
  });
  assert.equal(errRes.status, "failed");
  assert.equal(errRes.httpCode, 422);
  assert.equal(errRes.detail, "Template not approved");
});
