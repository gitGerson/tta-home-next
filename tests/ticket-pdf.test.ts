import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateTicketPdfBuffer } from "../src/modules/tickets/services/ticket-pdf.service";
import type { TicketDTO } from "../src/modules/tickets/types";

describe("ticket PDF generator", () => {
  it("generates a valid PDF buffer with brand logos, form responses, and timeline", async () => {
    const sampleTicket: TicketDTO = {
      id: "tkt_test_001",
      ticketNumber: "PR-20261113-0001",
      customerId: "cust_001",
      customerName: "Pengunjung (tongtji.com)",
      customerPhone: "web_1b071d7e3dc7b0eb2455b2deb4977893",
      sessionId: "sess_001",
      formTemplateId: "tmpl_001",
      formTemplateTitle: "[PRODUK] Form Keluhan Produk",
      formFields: [
        { id: "f1", name: "nama_produk", label: "Nama Produk", type: "TEXT", required: true },
        { id: "f2", name: "kronologi_keluhan", label: "Kronologi Keluhan", type: "TEXTAREA", required: true },
      ],
      category: "PRODUK",
      title: "Kemasan produk teh melati bocor",
      status: "IN_PROGRESS",
      priority: "HIGH",
      formData: {
        nama_produk: "Teh Melati Celup 25s",
        kode_produksi: "BATCH-2026-11A",
        kronologi_keluhan:
          "Saat kemasan dibuka, beberapa kantong teh sobek dan bubuk teh keluar.",
        bersedia_dihubungi: true,
      },
      assignedAgentId: 1,
      assignedAgentName: "Super Admin",
      resolvedAt: null,
      closedAt: null,
      createdAt: "2026-11-13T07:00:00.000Z",
      updatedAt: "2026-11-13T07:15:00.000Z",
      attachments: [],
      activities: [
        {
          id: "act_1",
          ticketId: "tkt_test_001",
          actorType: "CUSTOMER",
          actorName: "Pengunjung (tongtji.com)",
          action: "CREATED",
          notes: "Form submitted via Web Chat",
          createdAt: "2026-11-13T07:00:00.000Z",
        },
        {
          id: "act_2",
          ticketId: "tkt_test_001",
          actorType: "AGENT",
          actorName: "Super Admin",
          action: "STATUS_CHANGE",
          fromStatus: "NEW",
          toStatus: "IN_PROGRESS",
          notes: "Sedang diverifikasi oleh tim QC.",
          createdAt: "2026-11-13T07:15:00.000Z",
        },
      ],
    };

    const buffer = await generateTicketPdfBuffer({
      ticket: sampleTicket,
      workOrder: null,
    });

    assert.ok(Buffer.isBuffer(buffer));
    assert.ok(buffer.byteLength > 5000, "PDF buffer should contain embedded assets and content");
    assert.equal(buffer.subarray(0, 5).toString("ascii"), "%PDF-");
  });
});
