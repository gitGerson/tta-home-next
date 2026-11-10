import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { NextRequest } from "next/server";
import {
  checkTicketTransition,
  getManualNextStatuses,
  isReopen,
} from "../src/modules/tickets/status-rules";
import { buildTicketPrefix } from "../src/modules/tickets/repositories/ticket.repository";
import { pickRoundRobinAgent } from "../src/modules/assignments/services/assignment.service";
import { workOrderRepository } from "../src/modules/work-orders/repositories/work-order.repository";
import { WorkOrderService } from "../src/modules/work-orders/services/work-order.service";
import { conversationService } from "../src/modules/conversations/services/conversation.service";
import { prisma } from "../src/lib/prisma";
import { GET as inboundGet } from "../app/inbound/route";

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

// -----------------------------------------------------------------------------
// 1. Ticket lifecycle rules
// -----------------------------------------------------------------------------
test("Ticket rules: forward path is allowed", () => {
  assert.deepEqual(checkTicketTransition("NEW", "IN_PROGRESS"), { ok: true });
  assert.deepEqual(checkTicketTransition("IN_PROGRESS", "RESOLVED"), { ok: true });
  assert.deepEqual(checkTicketTransition("RESOLVED", "CLOSED"), { ok: true });
});

test("Ticket rules: skipping or going backwards is rejected", () => {
  assert.equal(checkTicketTransition("NEW", "RESOLVED").ok, false);
  assert.equal(checkTicketTransition("NEW", "CLOSED").ok, false);
  assert.equal(checkTicketTransition("CLOSED", "NEW").ok, false);
  assert.equal(checkTicketTransition("RESOLVED", "NEW").ok, false);
});

test("Ticket rules: ESCALATED only through the system (work-order) path", () => {
  assert.equal(checkTicketTransition("IN_PROGRESS", "ESCALATED").ok, false);
  assert.equal(checkTicketTransition("IN_PROGRESS", "ESCALATED", { system: true }).ok, true);
});

test("Ticket rules: reopen requires a note; CLOSED reopen requires supervisor", () => {
  assert.equal(checkTicketTransition("RESOLVED", "IN_PROGRESS").ok, false);
  assert.equal(checkTicketTransition("RESOLVED", "IN_PROGRESS", { notes: "Customer complained again" }).ok, true);
  assert.equal(checkTicketTransition("CLOSED", "IN_PROGRESS", { notes: "Reopen" }).ok, false);
  assert.equal(
    checkTicketTransition("CLOSED", "IN_PROGRESS", { notes: "Reopen", canReopenClosed: true }).ok,
    true
  );
  assert.equal(isReopen("CLOSED", "IN_PROGRESS"), true);
  assert.equal(isReopen("NEW", "IN_PROGRESS"), false);
});

test("Ticket rules: UI next steps hide system-only and unauthorized reopen", () => {
  assert.deepEqual(getManualNextStatuses("IN_PROGRESS"), ["RESOLVED"]);
  assert.deepEqual(getManualNextStatuses("CLOSED"), []);
  assert.deepEqual(getManualNextStatuses("CLOSED", { canReopenClosed: true }), ["IN_PROGRESS"]);
  assert.deepEqual(getManualNextStatuses("RESOLVED"), ["CLOSED", "IN_PROGRESS"]);
});

// -----------------------------------------------------------------------------
// 2. Ticket numbering
// -----------------------------------------------------------------------------
test("Ticket prefix uses Asia/Jakarta business day and category code", () => {
  // 2026-11-10 18:30 UTC is already 2026-11-11 01:30 in Jakarta (UTC+7)
  const lateUtc = new Date("2026-11-10T18:30:00Z");
  assert.equal(buildTicketPrefix("PRODUK", lateUtc), "PR-20261111-");
  assert.equal(buildTicketPrefix("KULINER", lateUtc), "CL-20261111-");
  assert.equal(buildTicketPrefix("GENERAL", lateUtc), "GN-20261111-");
});

// -----------------------------------------------------------------------------
// 3. Round-robin selection
// -----------------------------------------------------------------------------
test("Round-robin: fewest active chats wins", () => {
  const pick = pickRoundRobinAgent([
    { id: 1, name: "A", activeCount: 3, lastAssignedAt: null },
    { id: 2, name: "B", activeCount: 1, lastAssignedAt: new Date() },
  ]);
  assert.equal(pick?.id, 2);
});

test("Round-robin: equal load -> least recently assigned (never-assigned first)", () => {
  const t = Date.now();
  const pick = pickRoundRobinAgent([
    { id: 1, name: "A", activeCount: 0, lastAssignedAt: new Date(t - 1_000) },
    { id: 2, name: "B", activeCount: 0, lastAssignedAt: new Date(t - 60_000) },
    { id: 3, name: "C", activeCount: 0, lastAssignedAt: new Date(t - 5_000) },
  ]);
  assert.equal(pick?.id, 2);

  const fresh = pickRoundRobinAgent([
    { id: 1, name: "A", activeCount: 0, lastAssignedAt: new Date(t - 60_000) },
    { id: 9, name: "New", activeCount: 0, lastAssignedAt: null },
  ]);
  assert.equal(fresh?.id, 9);
  assert.equal(pickRoundRobinAgent([]), null);
});

// -----------------------------------------------------------------------------
// 4. Duplicate work-order prevention
// -----------------------------------------------------------------------------
test("Escalation: a second concurrent/duplicate claim is refused before HOME is called", async () => {
  const previous = process.env.HOME_INTEGRATION_ENABLED;
  process.env.HOME_INTEGRATION_ENABLED = "true";
  try {
    stub(prisma.ticket, "findUnique", async () => ({
      id: "t-1",
      ticketNumber: "PR-20261110-0001",
      status: "IN_PROGRESS",
      category: "PRODUK",
      title: "Kemasan rusak",
      formData: {},
      customer: { id: "c-1", name: "Budi", phoneNumber: null },
      attachments: [],
      workOrder: { status: "PENDING" },
    }));
    stub(workOrderRepository, "claimForEscalation", async () => null);

    const res = await new WorkOrderService().escalateTicket(
      { ticketId: "t-1", department: "PRODUKSI", picId: "pic-1", picName: "PIC" },
      { id: 1, name: "Agent", email: "a@tongtji.com" }
    );
    assert.equal(res.success, false);
    assert.match(res.message || "", /sedang diproses|sudah terkirim/);
  } finally {
    process.env.HOME_INTEGRATION_ENABLED = previous;
  }
});

test("Escalation: only IN_PROGRESS tickets can be escalated", async () => {
  const previous = process.env.HOME_INTEGRATION_ENABLED;
  process.env.HOME_INTEGRATION_ENABLED = "true";
  try {
    stub(prisma.ticket, "findUnique", async () => ({
      id: "t-2",
      status: "RESOLVED",
      attachments: [],
      customer: { id: "c", name: null, phoneNumber: null },
    }));
    await assert.rejects(
      new WorkOrderService().escalateTicket(
        { ticketId: "t-2", department: "AUDIT", picId: "pic-1", picName: "PIC" },
        { id: 1, name: "Agent", email: "a@tongtji.com" }
      ),
      /In Progress/
    );
  } finally {
    process.env.HOME_INTEGRATION_ENABLED = previous;
  }
});

// -----------------------------------------------------------------------------
// 5. /inbound performs no writes on GET
// -----------------------------------------------------------------------------
test("/inbound GET without cookie redirects to the start page and creates nothing", async () => {
  let createCalls = 0;
  stub(conversationService, "resolveOrCreateInboundVisitorRoom", async () => {
    createCalls++;
    return { sessionToken: "x", visitorToken: "y", isNew: true };
  });
  stub(conversationService, "findInboundVisitorRoom", async () => null);

  const res = await inboundGet(new NextRequest("http://localhost:3000/inbound?ref=tongtji.com"));
  assert.equal(res.status, 307);
  const location = res.headers.get("location") || "";
  assert.match(location, /\/inbound\/start\?ref=tongtji\.com$/);
  assert.equal(createCalls, 0);
});

test("/inbound GET with a known visitor cookie goes straight to the chat", async () => {
  stub(conversationService, "findInboundVisitorRoom", async () => "room-token-123");
  const res = await inboundGet(
    new NextRequest("http://localhost:3000/inbound", {
      headers: { cookie: "tta_inbound_token=web_abc" },
    })
  );
  assert.equal(res.status, 307);
  assert.match(res.headers.get("location") || "", /\/c\/room-token-123$/);
});
