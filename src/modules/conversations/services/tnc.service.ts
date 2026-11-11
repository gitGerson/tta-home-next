import { prisma } from "@/lib/prisma";
import type { TncConfigDTO } from "../types";
import type { UpdateTncConfigInput } from "../schemas/tnc.schema";

const SYSTEM_SETTING_KEY = "TNC_CONTENT_CONFIG";

export const DEFAULT_TNC_HTML = `<h2>1. Ketentuan Umum Layanan</h2>
<p>Selamat datang di kanal resmi <strong>Tong Tji Customer Care</strong>. Layanan ini disediakan untuk membantu pertanyaan, masukan, maupun keluhan terkait <strong>Produk Ritel</strong> dan <strong>Outlet Kuliner (Tea House / Tea Bar)</strong> Tong Tji.</p>
<blockquote><p>Seluruh riwayat percakapan, formulir, dan bukti lampiran dalam sesi ini dicatat secara resmi guna memastikan tindak lanjut yang akurat oleh tim terkait.</p></blockquote>
<h2>2. Perlindungan &amp; Privasi Data Pelanggan</h2>
<ul>
<li><strong>Kerahasiaan Identitas:</strong> Nama, nomor telepon WhatsApp, dan detail transaksi Anda hanya digunakan untuk keperluan verifikasi serta penyelesaian laporan.</li>
<li><strong>Penyimpanan Bukti:</strong> Foto struk, kode produksi, atau video produk disimpan secara privat dan hanya dapat diakses oleh petugas resmi Tong Tji.</li>
<li><strong>Persetujuan Per Sesi:</strong> Setiap sesi layanan baru memerlukan konfirmasi persetujuan agar hak privasi dan transparansi layanan tetap terjaga.</li>
</ul>
<h2>3. Etika &amp; Jam Operasional</h2>
<ol>
<li>Mohon menyampaikan informasi dan bukti pendukung secara jelas serta faktual.</li>
<li>Layanan percakapan langsung dengan agen mengikuti jam operasional resmi Customer Care Tong Tji.</li>
<li>Laporan di luar jam operasional tetap akan tercatat melalui sistem tiket otomatis dan ditindaklanjuti pada hari kerja berikutnya.</li>
</ol>`;

export const DEFAULT_TNC_CONFIG: TncConfigDTO = {
  isActive: true,
  title: "Syarat & Ketentuan",
  subtitle: "",
  contentHtml: DEFAULT_TNC_HTML,
  consentNoticeText: "Dengan memilih opsi atau mengirim pesan, Anda menyetujui",
  version: 1,
  updatedAt: null,
};

/**
 * Lightweight bidirectional converter between clean HTML (TipTap) and Markdown
 * so admins can edit in either Rich Visual mode or Markdown mode.
 */
export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  let md = html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "### $1\n\n")
    .replace(/<blockquote[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/blockquote>/gi, "> $1\n\n")
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, "> $1\n\n")
    .replace(/<hr\s*\/?>/gi, "---\n\n");

  // Handle unordered lists
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner: string) => {
    const items = inner
      .replace(/<li[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/li>/gi, "- $1\n")
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n");
    return `${items.trim()}\n\n`;
  });

  // Handle ordered lists
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner: string) => {
    let idx = 0;
    const items = inner
      .replace(/<li[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>\s*<\/li>/gi, (__, content: string) => {
        idx += 1;
        return `${idx}. ${content}\n`;
      })
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (__, content: string) => {
        idx += 1;
        return `${idx}. ${content}\n`;
      });
    return `${items.trim()}\n\n`;
  });

  // Inline formatting & paragraphs
  md = md
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, "<u>$1</u>")
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n\n")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');

  return md.replace(/\n{3,}/g, "\n\n").trim();
}

function formatInlineMarkdown(line: string): string {
  return line
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

export function markdownToHtml(md: string): string {
  if (!md || !md.trim()) return "<p></p>";
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      out.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      out.push("</ol>");
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }

    if (/^---+$/.test(line)) {
      closeLists();
      out.push("<hr />");
      continue;
    }

    if (line.startsWith("### ")) {
      closeLists();
      out.push(`<h3>${formatInlineMarkdown(line.slice(4).trim())}</h3>`);
      continue;
    }

    if (line.startsWith("## ")) {
      closeLists();
      out.push(`<h2>${formatInlineMarkdown(line.slice(3).trim())}</h2>`);
      continue;
    }

    if (line.startsWith("# ")) {
      closeLists();
      out.push(`<h2>${formatInlineMarkdown(line.slice(2).trim())}</h2>`);
      continue;
    }

    if (line.startsWith("> ")) {
      closeLists();
      out.push(`<blockquote><p>${formatInlineMarkdown(line.slice(2).trim())}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      if (inOl) {
        out.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        out.push("<ul>");
        inUl = true;
      }
      out.push(`<li><p>${formatInlineMarkdown(line.replace(/^[-*]\s+/, "").trim())}</p></li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      if (inUl) {
        out.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        out.push("<ol>");
        inOl = true;
      }
      out.push(`<li><p>${formatInlineMarkdown(line.replace(/^\d+\.\s+/, "").trim())}</p></li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${formatInlineMarkdown(line)}</p>`);
  }

  closeLists();
  return out.join("");
}

/**
 * Pure helper to evaluate whether a customer has accepted T&C for the current active session.
 * Ensures T&C is required every time a new session starts.
 */
export function evaluateSessionConsent(params: {
  tncIsActive: boolean;
  hasAcceptedConsent: boolean;
  consentAcceptedAt: Date | string | null;
  latestSession: {
    status: string;
    createdAt: Date | string;
  } | null;
}): boolean {
  if (!params.tncIsActive) {
    return true;
  }

  // If there is no session yet, or the latest session is already RESOLVED / CLOSED,
  // starting or entering live chat initiates a new session that requires fresh T&C consent.
  if (
    !params.latestSession ||
    params.latestSession.status === "RESOLVED" ||
    params.latestSession.status === "CLOSED"
  ) {
    return false;
  }

  if (!params.hasAcceptedConsent || !params.consentAcceptedAt) {
    return false;
  }

  const acceptedMs = new Date(params.consentAcceptedAt).getTime();
  const sessionCreatedMs = new Date(params.latestSession.createdAt).getTime();

  if (Number.isNaN(acceptedMs) || Number.isNaN(sessionCreatedMs)) {
    return false;
  }

  // Allow 2-second clock skew tolerance when session & consent are created together
  return acceptedMs + 2000 >= sessionCreatedMs;
}

export class TncService {
  async getTncConfig(): Promise<TncConfigDTO> {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SYSTEM_SETTING_KEY },
    });

    if (!row || !row.value) {
      return DEFAULT_TNC_CONFIG;
    }

    try {
      const parsed = JSON.parse(row.value) as Partial<TncConfigDTO>;
      return {
        isActive: typeof parsed.isActive === "boolean" ? parsed.isActive : true,
        title: parsed.title || DEFAULT_TNC_CONFIG.title,
        subtitle:
          typeof parsed.subtitle === "string"
            ? parsed.subtitle
            : DEFAULT_TNC_CONFIG.subtitle,
        contentHtml: parsed.contentHtml || DEFAULT_TNC_CONFIG.contentHtml,
        consentNoticeText:
          parsed.consentNoticeText || DEFAULT_TNC_CONFIG.consentNoticeText,
        version: typeof parsed.version === "number" ? parsed.version : 1,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      };
    } catch {
      return DEFAULT_TNC_CONFIG;
    }
  }

  async updateTncConfig(input: UpdateTncConfigInput): Promise<TncConfigDTO> {
    const current = await this.getTncConfig();
    const nextVersion = (current.version || 1) + 1;

    const payload = {
      isActive: input.isActive,
      title: input.title.trim(),
      subtitle: input.subtitle.trim(),
      contentHtml: input.contentHtml.trim(),
      consentNoticeText: input.consentNoticeText.trim(),
      version: nextVersion,
    };

    const saved = await prisma.systemSetting.upsert({
      where: { key: SYSTEM_SETTING_KEY },
      create: {
        key: SYSTEM_SETTING_KEY,
        value: JSON.stringify(payload),
        description: "Customer Web-Chat Terms & Conditions (T&C) and Privacy Policy",
      },
      update: {
        value: JSON.stringify(payload),
      },
    });

    return {
      ...payload,
      updatedAt: saved.updatedAt.toISOString(),
    };
  }
}

export const tncService = new TncService();

