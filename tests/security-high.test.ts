import assert from "node:assert/strict";
import { test } from "node:test";
import crypto from "node:crypto";
import { POST as homeWebhookHandler } from "../app/api/webhooks/home/route";
import { POST as qontakWebhookHandler } from "../app/api/webhooks/qontak/route";
import { isAuthorizedForScope } from "../server/realtime-auth.mjs";
import { verifyHomeWebhookSignature } from "../src/integrations/home/adapter";
import { NextRequest } from "next/server";

test("verifyHomeWebhookSignature: accurately validates valid HMAC SHA-256 signature", () => {
  const secret = "test_home_secret_key_123";
  const body = JSON.stringify({ woId: "WO-2026-0001", status: "INVESTIGATING" });
  const validSignature = crypto.createHmac("sha256", secret).update(body).digest("hex");

  assert.equal(verifyHomeWebhookSignature(body, validSignature, secret), true);
  assert.equal(verifyHomeWebhookSignature(body, "invalid_forged_signature", secret), false);
  assert.equal(verifyHomeWebhookSignature(body, null, secret), false);
});

test("HOME Webhook: rejects requests with MISSING signature header when secret is configured", async () => {
  process.env.HOME_INTEGRATION_ENABLED = "true";
  process.env.HOME_WEBHOOK_SECRET = "production_secret_test";
  const body = JSON.stringify({ woId: "WO-2026-0001", status: "CLOSED" });

  // Request with NO x-home-signature header
  const req = new NextRequest("http://localhost:3000/api/webhooks/home", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });

  const res = await homeWebhookHandler(req);
  assert.equal(res.status, 401);
  const data = await res.json();
  assert.ok(data.error.includes("Invalid or missing webhook signature"));
});

test("HOME Webhook: rejects requests with INVALID signature header", async () => {
  process.env.HOME_INTEGRATION_ENABLED = "true";
  process.env.HOME_WEBHOOK_SECRET = "production_secret_test";
  const body = JSON.stringify({ woId: "WO-2026-0001", status: "CLOSED" });

  const req = new NextRequest("http://localhost:3000/api/webhooks/home", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-home-signature": "bogus_signature_value",
    },
    body,
  });

  const res = await homeWebhookHandler(req);
  assert.equal(res.status, 401);
});

test("Qontak Webhook: rejects requests with invalid callback token when configured", async () => {
  process.env.QONTAK_WEBHOOK_TOKEN = "configured_secret_token_123";

  // Invalid token
  const invalidReq = new Request("http://localhost:3000/api/webhooks/qontak?token=wrong_token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ verify_info: "test_verification" }),
  });
  const invalidRes = await qontakWebhookHandler(invalidReq);
  assert.equal(invalidRes.status, 403);

  // Valid token
  const validReq = new Request("http://localhost:3000/api/webhooks/qontak?token=configured_secret_token_123", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ verify_info: "test_verification" }),
  });
  const validRes = await qontakWebhookHandler(validReq);
  assert.equal(validRes.status, 200);
});

test("WebSocket Gateway: blocks anonymous socket from subscribing to agent scopes", async () => {
  const anonymousWs = { user: null, customerToken: null };

  const canSubConversations = await isAuthorizedForScope(anonymousWs, "conversations:list");
  assert.equal(canSubConversations, false);

  const canSubTickets = await isAuthorizedForScope(anonymousWs, "tickets:list");
  assert.equal(canSubTickets, false);

  const canSubTemplates = await isAuthorizedForScope(anonymousWs, "forms:templates");
  assert.equal(canSubTemplates, false);

  const canSubMetrics = await isAuthorizedForScope(anonymousWs, "dashboard:metrics");
  assert.equal(canSubMetrics, false);

  const canSubUser = await isAuthorizedForScope(anonymousWs, "user:1");
  assert.equal(canSubUser, false);
});

test("WebSocket Gateway: agent workspace scopes require the matching permission", async () => {
  const agentWs = {
    user: { userId: 5, username: "agent_siti", role: "agent" },
    customerToken: null,
  };
  const fullAccess = {
    loadAccess: async () => ({
      superAdmin: false,
      permissions: new Set([
        "conversations.read_all",
        "tickets.read",
        "forms.read",
        "reports.read",
      ]),
    }),
    findSession: async () => null,
  };
  const noAccess = {
    loadAccess: async () => ({ superAdmin: false, permissions: new Set<string>() }),
    findSession: async () => null,
  };

  assert.equal(await isAuthorizedForScope(agentWs, "conversations:list", null, fullAccess), true);
  assert.equal(await isAuthorizedForScope(agentWs, "tickets:list", null, fullAccess), true);
  assert.equal(await isAuthorizedForScope(agentWs, "forms:templates", null, fullAccess), true);
  assert.equal(await isAuthorizedForScope(agentWs, "dashboard:metrics", null, fullAccess), true);
  assert.equal(await isAuthorizedForScope(agentWs, "session:any_session_id", null, fullAccess), true);

  // Logged in but without permissions: denied
  assert.equal(await isAuthorizedForScope(agentWs, "conversations:list", null, noAccess), false);
  assert.equal(await isAuthorizedForScope(agentWs, "session:any_session_id", null, noAccess), false);

  // Unknown scopes are denied even with permissions
  assert.equal(await isAuthorizedForScope(agentWs, "internal:secret", null, fullAccess), false);

  // User scope check: match userId
  assert.equal(await isAuthorizedForScope(agentWs, "user:5", null, noAccess), true);
  assert.equal(await isAuthorizedForScope(agentWs, "user:99", null, fullAccess), false);
});

test("WebSocket Gateway: denies customer socket subscription to session without valid token", async () => {
  const customerWsWithoutToken = {
    user: null,
    customerToken: null,
  };

  const allowed = await isAuthorizedForScope(customerWsWithoutToken, "session:sess_123");
  assert.equal(allowed, false);
});

test("HOME Webhook: returns 404 while the integration is disabled", async () => {
  const previous = process.env.HOME_INTEGRATION_ENABLED;
  process.env.HOME_INTEGRATION_ENABLED = "false";
  try {
    const req = new NextRequest("http://localhost:3000/api/webhooks/home", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ woId: "WO-1", status: "RESOLVED" }),
    });
    const res = await homeWebhookHandler(req);
    assert.equal(res.status, 404);
  } finally {
    process.env.HOME_INTEGRATION_ENABLED = previous;
  }
});