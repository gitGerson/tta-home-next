import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { updateTncConfigSchema } from "../src/modules/conversations/schemas/tnc.schema";
import {
  htmlToMarkdown,
  markdownToHtml,
  evaluateSessionConsent,
  DEFAULT_TNC_CONFIG,
} from "../src/modules/conversations/services/tnc.service";

describe("T&C Builder & Per-Session Live Chat Consent", () => {
  describe("updateTncConfigSchema", () => {
    it("accepts valid T&C configuration payload", () => {
      const parsed = updateTncConfigSchema.parse({
        isActive: true,
        title: "Syarat & Kebijakan Privasi",
        subtitle: "Mohon setujui sebelum memulai chat.",
        contentHtml: "<h2>1. Privasi Data</h2><p>Data Anda aman bersama kami.</p>",
        consentNoticeText: "Dengan memilih opsi atau mengirim pesan, Anda menyetujui",
      });
      assert.equal(parsed.isActive, true);
      assert.equal(parsed.title, "Syarat & Kebijakan Privasi");
    });

    it("rejects empty title or too short contentHtml", () => {
      assert.throws(() => {
        updateTncConfigSchema.parse({
          isActive: true,
          title: "AB",
          subtitle: "",
          contentHtml: "<p>x</p>",
          consentNoticeText: "OK",
        });
      });
    });
  });

  describe("Markdown <-> HTML Conversion", () => {
    it("converts TipTap HTML to readable Markdown", () => {
      const md = htmlToMarkdown(DEFAULT_TNC_CONFIG.contentHtml);
      assert.match(md, /## 1\. Ketentuan Umum Layanan/);
      assert.match(md, /\*\*Tong Tji Customer Care\*\*/);
      assert.match(md, /- \*\*Kerahasiaan Identitas:\*\*/);
      assert.match(md, /1\. Mohon menyampaikan informasi/);
    });

    it("converts Markdown headings, lists, blockquotes, and inline styles to HTML", () => {
      const sampleMd = [
        "## Kebijakan Privasi",
        "Selamat datang di **Tong Tji** layanan *resmi*.",
        "> Catatan penting bagi pelanggan.",
        "- Poin pertama",
        "- Poin kedua",
        "1. Langkah satu",
        "2. Langkah dua",
      ].join("\n");

      const html = markdownToHtml(sampleMd);
      assert.match(html, /<h2>Kebijakan Privasi<\/h2>/);
      assert.match(html, /<strong>Tong Tji<\/strong>/);
      assert.match(html, /<em>resmi<\/em>/);
      assert.match(html, /<blockquote><p>Catatan penting bagi pelanggan\.<\/p><\/blockquote>/);
      assert.match(html, /<ul><li><p>Poin pertama<\/p><\/li><li><p>Poin kedua<\/p><\/li><\/ul>/);
      assert.match(html, /<ol><li><p>Langkah satu<\/p><\/li><li><p>Langkah dua<\/p><\/li><\/ol>/);
    });
  });

  describe("evaluateSessionConsent (Per-Session T&C Gate)", () => {
    it("requires consent when customer has no session yet", () => {
      const allowed = evaluateSessionConsent({
        tncIsActive: true,
        hasAcceptedConsent: true,
        consentAcceptedAt: "2026-10-29T01:00:00.000Z",
        latestSession: null,
      });
      assert.equal(allowed, false);
    });

    it("requires consent again when previous session is RESOLVED or CLOSED", () => {
      const allowedResolved = evaluateSessionConsent({
        tncIsActive: true,
        hasAcceptedConsent: true,
        consentAcceptedAt: "2026-10-29T01:05:00.000Z",
        latestSession: {
          status: "RESOLVED",
          createdAt: "2026-10-29T01:00:00.000Z",
        },
      });
      assert.equal(allowedResolved, false);

      const allowedClosed = evaluateSessionConsent({
        tncIsActive: true,
        hasAcceptedConsent: true,
        consentAcceptedAt: "2026-10-29T01:05:00.000Z",
        latestSession: {
          status: "CLOSED",
          createdAt: "2026-10-29T01:00:00.000Z",
        },
      });
      assert.equal(allowedClosed, false);
    });

    it("requires consent when a new active session started AFTER previous consentAcceptedAt", () => {
      const allowed = evaluateSessionConsent({
        tncIsActive: true,
        hasAcceptedConsent: true,
        consentAcceptedAt: "2026-10-28T10:00:00.000Z",
        latestSession: {
          status: "BOT",
          createdAt: "2026-10-29T03:00:00.000Z",
        },
      });
      assert.equal(allowed, false);
    });

    it("grants consent when customer accepted T&C during the current active session", () => {
      const allowed = evaluateSessionConsent({
        tncIsActive: true,
        hasAcceptedConsent: true,
        consentAcceptedAt: "2026-10-29T03:01:00.000Z",
        latestSession: {
          status: "ACTIVE",
          createdAt: "2026-10-29T03:00:00.000Z",
        },
      });
      assert.equal(allowed, true);
    });

    it("bypasses gate when T&C is disabled by admin", () => {
      const allowed = evaluateSessionConsent({
        tncIsActive: false,
        hasAcceptedConsent: false,
        consentAcceptedAt: null,
        latestSession: {
          status: "BOT",
          createdAt: "2026-10-29T03:00:00.000Z",
        },
      });
      assert.equal(allowed, true);
    });
  });
});

