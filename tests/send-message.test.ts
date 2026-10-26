import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import type { AddressInfo } from "node:net";
import { sendWhatsAppMessage } from "../src/integrations/qontak/adapter";
import { QontakAdapterError } from "../src/integrations/qontak/client";

test("Qontak Send Message API routes exact channel types and handles provider responses over multipart HTTP", async (t) => {
  process.env.QONTAK_ACCESS_TOKEN = "dummy-user";

  let status = 201;
  let data: Record<string, unknown> = {
    status: "success",
    data: { id: "message-id" },
  };
  let html = false;
  const paths: string[] = [];

  const mock = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    assert.equal(req.method, "POST");
    assert.equal(req.headers.authorization, "Bearer dummy-user");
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
  process.env.QONTAK_API_BASE_URL = `http://127.0.0.1:${addr.port}/api/open`;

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
    "/api/open/v1/messages/whatsapp",
    "/api/open/v1/messages/whatsapp",
    "/api/open/v1/messages/wa_cloud",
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

