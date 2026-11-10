import assert from "node:assert/strict";
import { test } from "node:test";
import crypto from "node:crypto";
import {
  homeDepartmentSchema,
  createHomeWorkOrderInputSchema,
  homeStatusWebhookSchema,
} from "../src/integrations/home/schemas";
import {
  fetchDepartmentPics,
  createWorkOrder,
  verifyHomeWebhookSignature,
  isMockMode,
} from "../src/integrations/home/adapter";
import { HOME_DISABLED_MESSAGE } from "../src/integrations/home/client";
import { WorkOrderService } from "../src/modules/work-orders/services/work-order.service";

test("Home schemas validate departments and input fields properly", () => {
  // Test Department enum
  assert.equal(homeDepartmentSchema.safeParse("PRODUKSI").success, true);
  assert.equal(homeDepartmentSchema.safeParse("MARKETING").success, true);
  assert.equal(homeDepartmentSchema.safeParse("AUDIT").success, true);
  assert.equal(homeDepartmentSchema.safeParse("FINANCE").success, false);

  // Test create work order input schema
  const validPayload = {
    ticketId: "t-123",
    ticketNumber: "TKT-2026-0001",
    category: "PRODUK",
    title: "Kemasan Teh Melati Rusak",
    department: "PRODUKSI",
    picId: "pic_prod_01",
    picName: "Budi Santoso",
    customer: {
      id: "cust-1",
      name: "Siti Rahma",
      phone: "081234567890",
    },
    evidenceUrls: [
      {
        fileName: "evidence.jpg",
        url: "/api/attachments/att-1/view",
        mimeType: "image/jpeg",
      },
    ],
    originatingAgent: {
      id: 1,
      name: "Admin CRM",
      email: "admin@tongtji.com",
    },
  };

  const parsedValid = createHomeWorkOrderInputSchema.safeParse(validPayload);
  assert.equal(parsedValid.success, true);

  // Missing mandatory picId
  const invalidPayload = {
    ...validPayload,
    picId: "",
  };
  const parsedInvalid = createHomeWorkOrderInputSchema.safeParse(invalidPayload);
  assert.equal(parsedInvalid.success, false);

  // Test inbound webhook payload schema
  const validWebhook = {
    event: "wo_status_updated",
    woId: "WO-PROD-20261028-1234",
    status: "RESOLVED",
    resolutionNotes: "Penggantian batch teh telah disetujui.",
    resolvedAt: "2026-10-28T10:00:00Z",
    investigatorName: "Budi Santoso",
  };
  const parsedWebhook = homeStatusWebhookSchema.safeParse(validWebhook);
  assert.equal(parsedWebhook.success, true);

  const invalidWebhook = {
    woId: "WO-123",
    status: "INVALID_STATUS",
  };
  assert.equal(homeStatusWebhookSchema.safeParse(invalidWebhook).success, false);
});

test("Home adapter provides mock PICs and creates work orders in mock mode", async () => {
  // Mock mode is opt-in (HOME_MOCK=true) and only outside production
  process.env.HOME_MOCK = "true";
  // Test fetching PICs
  const picsProduksi = await fetchDepartmentPics("PRODUKSI");
  assert.ok(picsProduksi.length > 0, "Produksi should return active PICs");
  assert.ok(picsProduksi.every((p) => p.department === "PRODUKSI" && p.active));

  const picsMarketing = await fetchDepartmentPics("MARKETING");
  assert.ok(picsMarketing.length > 0, "Marketing should return active PICs");
  assert.ok(picsMarketing.every((p) => p.department === "MARKETING" && p.active));

  const picsAudit = await fetchDepartmentPics("AUDIT");
  assert.ok(picsAudit.length > 0, "Audit should return active PICs");
  assert.ok(picsAudit.every((p) => p.department === "AUDIT" && p.active));

  // Test work order creation mock fallback
  const result = await createWorkOrder({
    ticketId: "ticket-mock-1",
    ticketNumber: "TKT-2026-9999",
    category: "KULINER",
    title: "Pelayanan Tea House Lambat",
    department: "MARKETING",
    picId: picsMarketing[0].id,
    picName: picsMarketing[0].name,
    customer: {
      id: "cust-9",
      name: "Pelanggan Setia",
    },
    originatingAgent: {
      id: 1,
      name: "Agent 1",
      email: "agent@tongtji.com",
    },
  });

  assert.equal(result.success, true);
  assert.ok(result.woId?.startsWith("WO-HOME-"), "WO ID should match mock prefix");
});

test("Home webhook signature verification validates HMAC SHA256", () => {
  const secret = "test-secret-key-123";
  const body = JSON.stringify({ woId: "WO-TEST-1", status: "RESOLVED" });
  const validSignature = crypto.createHmac("sha256", secret).update(body).digest("hex");

  // Valid signature check
  const isValid = verifyHomeWebhookSignature(body, validSignature, secret);
  assert.equal(isValid, true, "Signature should be valid when computed with same secret");

  // Tampered body or wrong signature
  const isInvalid = verifyHomeWebhookSignature(body, "wrong_signature_here", secret);
  assert.equal(isInvalid, false, "Wrong signature must be rejected");
});

test("WorkOrderService enforces mandatory PIC selection", async () => {
  process.env.HOME_INTEGRATION_ENABLED = "true";
  const service = new WorkOrderService();

  await assert.rejects(
    async () => {
      await service.escalateTicket(
        {
          ticketId: "test-ticket-id",
          department: "PRODUKSI",
          picId: "", // Empty PIC
          picName: "",
        },
        { id: 1, name: "Admin", email: "admin@tongtji.com" }
      );
    },
    {
      name: "Error",
      message: "Pilihan PIC (Person In Charge) aktif wajib ditentukan sebelum eskalasi ke HOME.",
    }
  );
});

test("HOME integration disabled: escalation and PIC lookup are refused", async () => {
  const previous = process.env.HOME_INTEGRATION_ENABLED;
  process.env.HOME_INTEGRATION_ENABLED = "false";
  try {
    const service = new WorkOrderService();
    await assert.rejects(
      service.escalateTicket(
        { ticketId: "t-1", department: "PRODUKSI", picId: "pic", picName: "PIC" },
        { id: 1, name: "Admin", email: "admin@tongtji.com" }
      ),
      { message: HOME_DISABLED_MESSAGE }
    );
    await assert.rejects(service.getDepartmentPics("PRODUKSI"), { message: HOME_DISABLED_MESSAGE });
    const retry = await service.processQueuedRetry("t-1", { id: 1, name: "Admin", email: "a@b.c" });
    assert.equal(retry.skipped, true);
    assert.equal(retry.reason, "home_integration_disabled");
  } finally {
    process.env.HOME_INTEGRATION_ENABLED = previous;
  }
});

test("HOME mock mode never activates in production or from a missing API key", () => {
  const prevMock = process.env.HOME_MOCK;
  const prevEnv = process.env.NODE_ENV;
  try {
    process.env.HOME_MOCK = "false";
    assert.equal(isMockMode(), false, "missing key must not imply mock");
    process.env.HOME_MOCK = "true";
    (process.env as Record<string, string>).NODE_ENV = "production";
    assert.equal(isMockMode(), false, "mock is never allowed in production");
  } finally {
    process.env.HOME_MOCK = prevMock;
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  }
});