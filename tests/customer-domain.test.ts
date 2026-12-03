import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { decideHostRouting, normalizeHost } from "../src/lib/host-routing";
import {
  buildCustomerChatUrl,
  getCustomerBaseUrl,
  getCustomerHost,
} from "../src/lib/app-urls";

const savedEnv = { APP_URL: process.env.APP_URL, CUSTOMER_APP_URL: process.env.CUSTOMER_APP_URL };
afterEach(() => {
  process.env.APP_URL = savedEnv.APP_URL;
  if (savedEnv.CUSTOMER_APP_URL === undefined) delete process.env.CUSTOMER_APP_URL;
  else process.env.CUSTOMER_APP_URL = savedEnv.CUSTOMER_APP_URL;
});

const CUSTOMER = "chat.tongtji.com";
const BASE = "https://chat.tongtji.com";
const route = (requestHost: string | null, pathname: string, search = "", customerHost: string | null = CUSTOMER) =>
  decideHostRouting({ requestHost, pathname, search, customerHost, customerBaseUrl: BASE });

// -----------------------------------------------------------------------------
// Host routing decisions
// -----------------------------------------------------------------------------
test("Customer host: customer surfaces and assets are allowed", () => {
  for (const path of [
    "/c/abc123",
    "/inbound",
    "/inbound/start",
    "/api/conversations/media/preview",
    "/api/conversations/upload",
    "/api/chatbot/media",
    "/_next/static/chunks/main.js",
    "/favicon/favicon.ico",
    "/assets/logo.png",
    "/robots.txt",
  ]) {
    assert.deepEqual(route(CUSTOMER, path), { action: "next" }, path);
  }
});

test("Customer host: everything else is 404 (CRM pages, webhooks, service workers)", () => {
  for (const path of [
    "/",
    "/login",
    "/live-chat",
    "/settings",
    "/tickets",
    "/api/webhooks/qontak",
    "/api/chatbot/media/upload",
    "/sw.js",
    "/firebase-messaging-sw.js",
    "/favicon/site.webmanifest",
    "/c/abc/extra",
  ]) {
    assert.deepEqual(route(CUSTOMER, path), { action: "not_found" }, path);
  }
});

test("CRM host: customer surfaces redirect to the customer domain (path + query kept)", () => {
  assert.deepEqual(route("crm.tongtji.com", "/c/abc123"), {
    action: "redirect",
    location: "https://chat.tongtji.com/c/abc123",
  });
  assert.deepEqual(route("crm.tongtji.com", "/inbound", "?ref=tongtji.com"), {
    action: "redirect",
    location: "https://chat.tongtji.com/inbound?ref=tongtji.com",
  });
});

test("CRM host: agent pages are untouched", () => {
  for (const path of ["/", "/login", "/live-chat", "/api/webhooks/qontak", "/api/conversations/media/preview"]) {
    assert.deepEqual(route("crm.tongtji.com", path), { action: "next" }, path);
  }
});

test("Feature off: no customer host configured -> pass-through everywhere", () => {
  assert.deepEqual(route("crm.tongtji.com", "/c/abc", "", null), { action: "next" });
  assert.deepEqual(route("anything", "/login", "", null), { action: "next" });
});

test("normalizeHost: forwarded lists, ports and case are handled", () => {
  assert.equal(normalizeHost("Chat.TongTji.com:443"), "chat.tongtji.com");
  assert.equal(normalizeHost("chat.tongtji.com, 10.0.0.1"), "chat.tongtji.com");
  assert.equal(normalizeHost("[::1]:3000"), "::1");
  assert.equal(normalizeHost(""), null);
  assert.equal(normalizeHost(null), null);
});

// -----------------------------------------------------------------------------
// URL helpers
// -----------------------------------------------------------------------------
test("Customer links use CUSTOMER_APP_URL when set", () => {
  process.env.APP_URL = "https://crm.tongtji.com";
  process.env.CUSTOMER_APP_URL = "https://chat.tongtji.com/";
  assert.equal(getCustomerHost(), "chat.tongtji.com");
  assert.equal(getCustomerBaseUrl(), "https://chat.tongtji.com");
  assert.equal(buildCustomerChatUrl("tok123"), "https://chat.tongtji.com/c/tok123");
});

test("Customer links fall back to APP_URL when CUSTOMER_APP_URL is unset or same host", () => {
  process.env.APP_URL = "https://crm.tongtji.com";
  delete process.env.CUSTOMER_APP_URL;
  assert.equal(getCustomerHost(), null);
  assert.equal(buildCustomerChatUrl("tok123"), "https://crm.tongtji.com/c/tok123");

  process.env.CUSTOMER_APP_URL = "https://crm.tongtji.com";
  assert.equal(getCustomerHost(), null, "same host as APP_URL disables host routing");
});
