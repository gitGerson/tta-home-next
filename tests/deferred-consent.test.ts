import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import {
  conversationService,
  CustomerConsentRequiredError,
} from "../src/modules/conversations/services/conversation.service";
import { conversationRepository } from "../src/modules/conversations/repositories/conversation.repository";
import { tncService, DEFAULT_TNC_CONFIG } from "../src/modules/conversations/services/tnc.service";
import { mediaAccessService } from "../src/modules/conversations/services/media-access.service";
import { cacheRedis } from "../src/infrastructure/redis/client";

const restores: Array<() => void> = [];
function stub<T extends object, K extends keyof T>(obj: T, key: K, impl: unknown) {
  const original = obj[key];
  (obj as Record<K, unknown>)[key] = impl;
  restores.push(() => {
    (obj as Record<K, unknown>)[key] = original;
  });
}
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const SESSION_CREATED = new Date("2026-11-11T03:00:00.000Z");
const STOP = new Error("stop-after-consent-check");

function setup(opts: {
  tncActive?: boolean;
  consentAcceptedAt: Date | null;
  sessionStatus?: string;
}) {
  const calls = { consentUpdated: 0, messageCreated: 0 };

  // Rate limiter: allow (no Redis in tests)
  stub(cacheRedis, "multi", () => ({
    set() { return this; },
    incr() { return this; },
    ttl() { return this; },
    exec: async () => [[null, "OK"], [null, 1], [null, 60]],
  }));
  stub(tncService, "getTncConfig", async () => ({
    ...DEFAULT_TNC_CONFIG,
    isActive: opts.tncActive ?? true,
  }));
  stub(mediaAccessService, "verifyCustomerAttachments", async () => []);
  const session = {
    id: "session-1",
    status: opts.sessionStatus ?? "BOT",
    createdAt: SESSION_CREATED,
    assignedAgentId: null,
  };
  stub(conversationRepository, "findRoomByToken", async () => ({
    id: "room-1",
    customerIdentityId: "cust-1",
    customerIdentity: {
      hasAcceptedConsent: Boolean(opts.consentAcceptedAt),
      consentAcceptedAt: opts.consentAcceptedAt,
      channelIntegrationId: "ch",
      name: null,
      phoneNumber: null,
    },
    sessions: [session],
  }));
  stub(conversationRepository, "findRoomConsentRefByToken", async () => ({
    id: "room-1",
    customerIdentityId: "cust-1",
    customerIdentity: {
      hasAcceptedConsent: Boolean(opts.consentAcceptedAt),
      consentAcceptedAt: opts.consentAcceptedAt,
    },
    sessions: [{ status: session.status, createdAt: session.createdAt }],
  }));
  // Recent activity, so the 24h auto-resolve branch is skipped
  stub(conversationRepository, "getOrCreateActiveSession", async () => ({
    session,
    created: false,
  }));
  stub(conversationRepository, "updateCustomerConsent", async () => {
    calls.consentUpdated += 1;
  });
  // Stop right after the consent check (message persistence is out of scope here)
  stub(conversationRepository, "createMessage", async () => {
    calls.messageCreated += 1;
    throw STOP;
  });
  return calls;
}

async function send(acceptConsent?: boolean) {
  const { prisma } = await import("../src/lib/prisma");
  stub(prisma.message, "findFirst", async () => ({ createdAt: new Date() }));
  return conversationService.sendCustomerMessage({
    token: "t".repeat(32),
    content: "Produk",
    acceptConsent,
  });
}

test("First send without consent is rejected and nothing is stored", async () => {
  const calls = setup({ consentAcceptedAt: null });
  await assert.rejects(send(), CustomerConsentRequiredError);
  assert.equal(calls.consentUpdated, 0);
  assert.equal(calls.messageCreated, 0);
});

test("First tap/send with acceptConsent records consent, then stores the message", async () => {
  const calls = setup({ consentAcceptedAt: null });
  await assert.rejects(send(true), STOP);
  assert.equal(calls.consentUpdated, 1);
  assert.equal(calls.messageCreated, 1);
});

test("Consent from an older session does not count for the new one", async () => {
  const calls = setup({ consentAcceptedAt: new Date("2026-11-10T00:00:00.000Z") });
  await assert.rejects(send(), CustomerConsentRequiredError);
  assert.equal(calls.messageCreated, 0);
});

test("Already consented in this session: send goes through without re-recording", async () => {
  const calls = setup({ consentAcceptedAt: new Date("2026-11-11T03:00:05.000Z") });
  await assert.rejects(send(), STOP);
  assert.equal(calls.consentUpdated, 0);
  assert.equal(calls.messageCreated, 1);
});

test("T&C disabled: no consent needed", async () => {
  const calls = setup({ tncActive: false, consentAcceptedAt: null });
  await assert.rejects(send(), STOP);
  assert.equal(calls.consentUpdated, 0);
});

test("Uploads: hasCustomerSessionConsent follows the same per-session rule", async () => {
  setup({ consentAcceptedAt: null });
  assert.equal(await conversationService.hasCustomerSessionConsent("t".repeat(32)), false);
  restores.splice(0).reverse().forEach((r) => r());

  setup({ consentAcceptedAt: new Date("2026-11-11T03:01:00.000Z") });
  assert.equal(await conversationService.hasCustomerSessionConsent("t".repeat(32)), true);
});
