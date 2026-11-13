import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { formatPhoneNumber } from "@/modules/conversations/utils/format";
import type { WorkOrderDTO } from "@/modules/work-orders/types";
import type { TicketDTO, TicketPriorityType, TicketStatusType } from "../types";

const INK = {
  black: "#111827",
  dark: "#1f2937",
  secondary: "#4b5563",
  muted: "#6b7280",
  rule: "#d1d5db",
  tableHeader: "#f3f4f6",
  rowAlt: "#fafafa",
  white: "#ffffff",
};

const STATUS_LABEL_ID: Record<TicketStatusType, string> = {
  NEW: "Baru",
  IN_PROGRESS: "Dalam Proses",
  ESCALATED: "Dieskalasi ke HOME",
  RESOLVED: "Selesai",
  CLOSED: "Ditutup",
};

const PRIORITY_LABEL_ID: Record<TicketPriorityType, string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  URGENT: "Mendesak",
};

const ACTION_LABEL_ID: Record<string, string> = {
  CREATED: "Tiket Dibuat",
  STATUS_CHANGE: "Perubahan Status",
  PRIORITY_CHANGE: "Perubahan Prioritas",
  ASSIGNED: "Penugasan Petugas",
  NOTE: "Catatan Petugas",
  ESCALATED: "Eskalasi Work Order",
};

function loadAssetBuffer(fileName: string): Buffer | null {
  try {
    const filePath = path.join(process.cwd(), "public", "assets", fileName);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

async function streamBodyToBuffer(body: unknown): Promise<Buffer | null> {
  if (!body) return null;
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);

  const maybeAwsBody = body as {
    transformToByteArray?: () => Promise<Uint8Array>;
    [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array | Buffer | string>;
  };

  if (typeof maybeAwsBody.transformToByteArray === "function") {
    const bytes = await maybeAwsBody.transformToByteArray();
    return Buffer.from(bytes);
  }

  if (typeof maybeAwsBody[Symbol.asyncIterator] === "function") {
    const chunks: Buffer[] = [];
    for await (const chunk of maybeAwsBody as AsyncIterable<
      Uint8Array | Buffer | string
    >) {
      chunks.push(
        typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk)
      );
    }
    return Buffer.concat(chunks);
  }

  return null;
}

async function fetchAttachmentBuffer(s3Key: string): Promise<Buffer | null> {
  try {
    const obj = await storageAdapter.getObject(s3Key);
    return await streamBodyToBuffer(obj.body);
  } catch {
    return null;
  }
}

function isEmbeddableImage(mimeType: string, fileName: string): boolean {
  const normalizedMime = mimeType.toLowerCase();
  const normalizedName = fileName.toLowerCase();
  return (
    normalizedMime === "image/png" ||
    normalizedMime === "image/jpeg" ||
    normalizedMime === "image/jpg" ||
    normalizedName.endsWith(".png") ||
    normalizedName.endsWith(".jpg") ||
    normalizedName.endsWith(".jpeg")
  );
}

function formatDateTimeId(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatFormValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Ya" : "Tidak";
  if (Array.isArray(val)) {
    if (val.length === 0) return "-";
    return val
      .map((item) =>
        typeof item === "object" && item !== null
          ? JSON.stringify(item)
          : String(item)
      )
      .join(", ");
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

export async function generateTicketPdfBuffer(params: {
  ticket: TicketDTO;
  workOrder?: WorkOrderDTO | null;
}): Promise<Buffer> {
  const { ticket, workOrder } = params;

  const brandLogo = loadAssetBuffer("logo.png");
  const watermarkLogo = loadAssetBuffer("logocrm-rbg.png");

  const attachments = ticket.attachments || [];
  const imageBuffers = new Map<string, Buffer>();
  await Promise.all(
    attachments.map(async (att) => {
      if (isEmbeddableImage(att.mimeType, att.fileName)) {
        const buf = await fetchAttachmentBuffer(att.s3Key);
        if (buf) {
          imageBuffers.set(att.id, buf);
        }
      }
    })
  );

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 44, bottom: 52, left: 44, right: 44 },
      bufferPages: true,
      info: {
        Title: `Laporan Tiket ${ticket.ticketNumber} - ${ticket.title}`,
        Author: "PT. Tong Tji Tea Indonesia",
        Subject: `Laporan Tiket Layanan Pelanggan (${ticket.ticketNumber})`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err) => reject(err));

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const leftX = doc.page.margins.left;
    const rightX = pageWidth - doc.page.margins.right;
    const contentWidth = rightX - leftX;
    const bottomLimit = pageHeight - doc.page.margins.bottom;

    const drawWatermark = () => {
      if (!watermarkLogo) return;
      doc.save();
      doc.opacity(0.1);
      const wmSize = 220;
      doc.image(
        watermarkLogo,
        (pageWidth - wmSize) / 2,
        (pageHeight - wmSize) / 2,
        { fit: [wmSize, wmSize], align: "center", valign: "center" }
      );
      doc.restore();
    };

    const addNewPage = () => {
      doc.addPage();
      drawWatermark();
      doc.y = doc.page.margins.top;
    };

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > bottomLimit) {
        addNewPage();
      }
    };

    const drawSectionHeading = (title: string) => {
      ensureSpace(30);
      doc.moveDown(0.5);
      const y = doc.y;
      doc
        .fillColor(INK.dark)
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .text(title.toUpperCase(), leftX, y, { width: contentWidth });
      const lineY = y + 14;
      doc
        .moveTo(leftX, lineY)
        .lineTo(rightX, lineY)
        .strokeColor(INK.dark)
        .lineWidth(0.75)
        .stroke();
      doc.y = lineY + 8;
    };

    drawWatermark();

    // -------------------------------------------------------------------------
    // 1. Kop Dokumen Formal (logo.png)
    // -------------------------------------------------------------------------
    const headerTop = doc.y;
    let logoCursorX = leftX;
    if (brandLogo) {
      doc.image(brandLogo, logoCursorX, headerTop + 4, {
        fit: [64, 34],
        valign: "center",
      });
      logoCursorX += 74;
    }

    doc
      .fillColor(INK.black)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("TONG TJI GROUP", logoCursorX, headerTop + 9, {
        width: 260,
      });
    doc
      .fillColor(INK.secondary)
      .font("Helvetica")
      .fontSize(8.5)
      .text("Customer Relationship Management System", logoCursorX, headerTop + 24, {
        width: 260,
      });

    doc
      .fillColor(INK.black)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("LAPORAN TIKET", rightX - 150, headerTop + 1, {
        width: 150,
        align: "right",
      });
    doc
      .fillColor(INK.dark)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(`No. ${ticket.ticketNumber}`, rightX - 150, headerTop + 15, {
        width: 150,
        align: "right",
      });
    doc
      .fillColor(INK.muted)
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Dicetak: ${formatDateTimeId(new Date().toISOString())} WIB`,
        rightX - 170,
        headerTop + 28,
        { width: 170, align: "right" }
      );

    const headerRuleY = headerTop + 44;
    doc
      .moveTo(leftX, headerRuleY)
      .lineTo(rightX, headerRuleY)
      .strokeColor(INK.black)
      .lineWidth(1.25)
      .stroke();
    doc.y = headerRuleY + 12;

    // -------------------------------------------------------------------------
    // 2. Judul / Subjek Tiket
    // -------------------------------------------------------------------------
    doc.font("Helvetica-Bold").fontSize(11);
    const titleH = doc.heightOfString(ticket.title, { width: contentWidth });
    ensureSpace(titleH + 22);
    const subjectY = doc.y;
    doc
      .fillColor(INK.black)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(ticket.title, leftX, subjectY + 12, { width: contentWidth });
    doc.y = subjectY + 12 + titleH + 8;

    // -------------------------------------------------------------------------
    // 3. Tabel Ringkasan Pelanggan & Penanganan (3 Kolom Monokrom)
    // -------------------------------------------------------------------------
    const colGap = 14;
    const colW = (contentWidth - colGap * 2) / 3;
    const statusText = STATUS_LABEL_ID[ticket.status] || ticket.status;
    const priorityText = PRIORITY_LABEL_ID[ticket.priority] || ticket.priority;

    const metaRows: Array<Array<[string, string]>> = [
      [
        ["Nama Pelanggan", ticket.customerName || "-"],
        ["Kategori", ticket.category || "-"],
        ["Tanggal Dibuat", `${formatDateTimeId(ticket.createdAt)} WIB`],
      ],
      [
        ["Kontak / ID", formatPhoneNumber(ticket.customerPhone) || "-"],
        ["Status", statusText],
        [
          "Tanggal Selesai",
          ticket.resolvedAt ? `${formatDateTimeId(ticket.resolvedAt)} WIB` : "-",
        ],
      ],
      [
        ["Petugas", ticket.assignedAgentName || "Belum ditugaskan"],
        ["Prioritas", priorityText],
        [
          "Tanggal Ditutup",
          ticket.closedAt ? `${formatDateTimeId(ticket.closedAt)} WIB` : "-",
        ],
      ],
    ];

    doc.font("Helvetica-Bold").fontSize(8.5);
    const rowHeights: number[] = metaRows.map((row) => {
      const maxValH = row.reduce((maxH, [, val]) => {
        const h = doc.heightOfString(val, { width: colW });
        return Math.max(maxH, h);
      }, 10);
      return Math.max(26, 11 + maxValH + 7);
    });

    const metaBlockH = rowHeights.reduce((sum, h) => sum + h, 0) + 10;
    ensureSpace(metaBlockH);

    const metaStartY = doc.y;
    doc
      .moveTo(leftX, metaStartY)
      .lineTo(rightX, metaStartY)
      .strokeColor(INK.rule)
      .lineWidth(0.5)
      .stroke();

    let rowY = metaStartY + 8;
    metaRows.forEach((row, rIdx) => {
      row.forEach(([lbl, val], cIdx) => {
        const colX = leftX + cIdx * (colW + colGap);
        doc
          .fillColor(INK.muted)
          .font("Helvetica")
          .fontSize(7.5)
          .text(lbl, colX, rowY, { width: colW });
        doc
          .fillColor(INK.black)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(val, colX, rowY + 10, { width: colW });
      });
      rowY += rowHeights[rIdx];
    });

    const metaEndY = metaStartY + metaBlockH;
    doc
      .moveTo(leftX, metaEndY)
      .lineTo(rightX, metaEndY)
      .strokeColor(INK.rule)
      .lineWidth(0.5)
      .stroke();
    doc.y = metaEndY + 8;

    // -------------------------------------------------------------------------
    // 4. Data Isian Formulir
    // -------------------------------------------------------------------------
    drawSectionHeading("Data Isian Formulir");

    const formEntries = Object.entries(ticket.formData || {});
    if (formEntries.length === 0) {
      ensureSpace(24);
      doc
        .fillColor(INK.muted)
        .font("Helvetica-Oblique")
        .fontSize(8.5)
        .text("Tidak ada data formulir yang tercatat.", leftX, doc.y);
      doc.moveDown(0.8);
    } else {
      const labelColW = 175;
      const valueColW = contentWidth - labelColW;

      ensureSpace(22);
      const thY = doc.y;
      doc.rect(leftX, thY, contentWidth, 20).fill(INK.tableHeader);
      doc
        .moveTo(leftX, thY)
        .lineTo(rightX, thY)
        .moveTo(leftX, thY + 20)
        .lineTo(rightX, thY + 20)
        .strokeColor(INK.rule)
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor(INK.dark)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text("PERTANYAAN / KOLOM", leftX + 8, thY + 6, {
          width: labelColW - 12,
        })
        .text("JAWABAN PELANGGAN", leftX + labelColW + 8, thY + 6, {
          width: valueColW - 14,
        });
      doc.y = thY + 20;

      formEntries.forEach(([key, rawVal], index) => {
        const label = formatFieldLabel(key);
        const valueText = formatFormValue(rawVal);

        doc.font("Helvetica-Bold").fontSize(8.5);
        const labelH = doc.heightOfString(label, { width: labelColW - 14 });
        doc.font("Helvetica").fontSize(8.5);
        const valH = doc.heightOfString(valueText, { width: valueColW - 14 });
        const rowH = Math.max(20, Math.max(labelH, valH) + 10);

        ensureSpace(rowH);
        const rY = doc.y;
        if (index % 2 === 1) {
          doc.rect(leftX, rY, contentWidth, rowH).fill(INK.rowAlt);
        }
        doc
          .moveTo(leftX, rY + rowH)
          .lineTo(rightX, rY + rowH)
          .strokeColor(INK.rule)
          .lineWidth(0.5)
          .stroke();

        doc
          .fillColor(INK.secondary)
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .text(label, leftX + 8, rY + 5, { width: labelColW - 14 });
        doc
          .fillColor(INK.black)
          .font("Helvetica")
          .fontSize(8.5)
          .text(valueText, leftX + labelColW + 8, rY + 5, {
            width: valueColW - 14,
          });
        doc.y = rY + rowH;
      });
      doc.moveDown(0.5);
    }

    // -------------------------------------------------------------------------
    // 5. Lampiran Bukti
    // -------------------------------------------------------------------------
    if (attachments.length > 0) {
      drawSectionHeading(`Lampiran Bukti (${attachments.length})`);

      for (const att of attachments) {
        const imgBuf = imageBuffers.get(att.id);
        if (imgBuf) {
          ensureSpace(185);
          const boxY = doc.y;
          doc
            .rect(leftX, boxY, contentWidth, 172)
            .strokeColor(INK.rule)
            .lineWidth(0.5)
            .stroke();
          doc
            .fillColor(INK.dark)
            .font("Helvetica-Bold")
            .fontSize(8)
            .text(
              `${att.fileName} (${formatBytes(att.fileSize)})`,
              leftX + 10,
              boxY + 7,
              { width: contentWidth - 20, ellipsis: true }
            );
          try {
            doc.image(imgBuf, leftX + 10, boxY + 22, {
              fit: [contentWidth - 20, 140],
              align: "center",
              valign: "center",
            });
          } catch {
            doc
              .fillColor(INK.muted)
              .font("Helvetica-Oblique")
              .fontSize(8)
              .text("Pratinjau gambar tidak tersedia di PDF.", leftX + 10, boxY + 30);
          }
          doc.y = boxY + 180;
        } else {
          ensureSpace(24);
          const rowY2 = doc.y;
          doc
            .rect(leftX, rowY2, contentWidth, 20)
            .strokeColor(INK.rule)
            .lineWidth(0.5)
            .stroke();
          doc
            .fillColor(INK.black)
            .font("Helvetica")
            .fontSize(8)
            .text(att.fileName, leftX + 8, rowY2 + 6, {
              width: contentWidth - 130,
              ellipsis: true,
              lineBreak: false,
            });
          doc
            .fillColor(INK.muted)
            .font("Helvetica")
            .fontSize(7.5)
            .text(
              `${att.mimeType} • ${formatBytes(att.fileSize)}`,
              rightX - 120,
              rowY2 + 6,
              { width: 112, align: "right", lineBreak: false }
            );
          doc.y = rowY2 + 25;
        }
      }
      doc.moveDown(0.4);
    }

    // -------------------------------------------------------------------------
    // 6. Eskalasi Work Order (HOME)
    // -------------------------------------------------------------------------
    if (workOrder) {
      drawSectionHeading("Eskalasi Work Order (HOME)");
      ensureSpace(78);
      const woY = doc.y;
      doc
        .rect(leftX, woY, contentWidth, 70)
        .strokeColor(INK.rule)
        .lineWidth(0.5)
        .stroke();

      const woRows: Array<[string, string]> = [
        ["ID Work Order", workOrder.homeWoId || "Menunggu Sinkronisasi"],
        ["Departemen / Status", `${workOrder.department} • ${workOrder.status}`],
        [
          "PIC Ditugaskan",
          workOrder.picEmail
            ? `${workOrder.picName} (${workOrder.picEmail})`
            : workOrder.picName,
        ],
        [
          "Dieskalasi Oleh",
          `${workOrder.escalatedByName || "-"} (${formatDateTimeId(
            workOrder.escalatedAt
          )} WIB)`,
        ],
      ];

      let wy = woY + 8;
      for (const [lbl, val] of woRows) {
        doc
          .fillColor(INK.muted)
          .font("Helvetica")
          .fontSize(8)
          .text(lbl, leftX + 10, wy, { width: 110 });
        doc
          .fillColor(INK.black)
          .font("Helvetica-Bold")
          .fontSize(8)
          .text(`: ${val}`, leftX + 120, wy, {
            width: contentWidth - 130,
            ellipsis: true,
            lineBreak: false,
          });
        wy += 15;
      }
      doc.y = woY + 78;
    }

    // -------------------------------------------------------------------------
    // 7. Riwayat Aktivitas & Catatan
    // -------------------------------------------------------------------------
    const activities = ticket.activities || [];
    if (activities.length > 0) {
      drawSectionHeading(`Riwayat Aktivitas & Catatan (${activities.length})`);
      for (const act of activities) {
        const actionLabel = ACTION_LABEL_ID[act.action] || act.action;
        const metaLine = `${formatDateTimeId(act.createdAt)} WIB  —  ${act.actorName} (${actionLabel})`;
        const fromLabel = act.fromStatus
          ? STATUS_LABEL_ID[act.fromStatus] || act.fromStatus
          : null;
        const toLabel = act.toStatus
          ? STATUS_LABEL_ID[act.toStatus] || act.toStatus
          : null;
        const transitionText =
          fromLabel && toLabel ? `Status: ${fromLabel} -> ${toLabel}` : "";
        const notesText = act.notes || "";
        const bodyText = [transitionText, notesText].filter(Boolean).join(" | ");

        doc.font("Helvetica").fontSize(8);
        const bodyH = bodyText
          ? doc.heightOfString(bodyText, { width: contentWidth - 16 })
          : 0;
        const itemH = 16 + (bodyH > 0 ? bodyH + 3 : 0);

        ensureSpace(itemH + 6);
        const itemY = doc.y;
        doc
          .fillColor(INK.dark)
          .font("Helvetica-Bold")
          .fontSize(8)
          .text(`• ${metaLine}`, leftX + 2, itemY, {
            width: contentWidth - 4,
          });
        if (bodyText) {
          doc
            .fillColor(INK.secondary)
            .font("Helvetica")
            .fontSize(8)
            .text(bodyText, leftX + 12, itemY + 12, {
              width: contentWidth - 16,
            });
        }
        doc.y = itemY + itemH + 4;
      }
    }

    // -------------------------------------------------------------------------
    // 8. Footer Halaman
    // -------------------------------------------------------------------------
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = pageHeight - 34;
      doc
        .moveTo(leftX, footerY - 6)
        .lineTo(rightX, footerY - 6)
        .strokeColor(INK.rule)
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor(INK.muted)
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          "Dokumen Internal — Layanan Pelanggan PT. Tong Tji Tea Indonesia",
          leftX,
          footerY,
          { lineBreak: false }
        );
      doc
        .fillColor(INK.muted)
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          `Halaman ${i + 1} dari ${range.count}`,
          rightX - 90,
          footerY,
          { width: 90, align: "right", lineBreak: false }
        );
      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  });
}
