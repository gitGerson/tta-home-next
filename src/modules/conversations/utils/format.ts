/**
 * Checks whether a raw identifier or phone string is a Web Inbound visitor token (e.g. "web_...").
 */
export function isWebVisitorId(raw?: string | null): boolean {
  if (!raw) return false;
  return /^web_/i.test(raw.trim());
}

/**
 * Format raw phone number into human-readable WhatsApp international format.
 * e.g. 6285156106221 -> +62 851-5610-6221
 * For Web Inbound visitor tokens (e.g. web_1b071d7e...), returns a concise "Web #1b071d7e" label
 * instead of stripping hex letters into a bogus phone number or overflowing the UI.
 */
export function formatPhoneNumber(raw?: string | null): string {
  if (!raw) return "Pelanggan";
  const trimmed = raw.trim();
  if (!trimmed) return "Pelanggan";

  if (isWebVisitorId(trimmed)) {
    const shortHash = trimmed.replace(/^web_/i, "").slice(0, 8);
    return shortHash ? `Web #${shortHash}` : "Web Visitor";
  }

  // Only format as a phone number if the string consists of phone characters
  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return trimmed.length > 20 ? `${trimmed.slice(0, 18)}...` : trimmed;
  }

  const cleaned = trimmed.replace(/\D/g, "");
  if (!cleaned) return trimmed;

  if (cleaned.startsWith("62")) {
    const prefix = "+62";
    const body = cleaned.slice(2);
    if (body.length >= 7) {
      const part1 = body.slice(0, 3);
      const part2 = body.slice(3, 7);
      const part3 = body.slice(7);
      return `${prefix} ${part1}-${part2}${part3 ? `-${part3}` : ""}`;
    }
    return `${prefix} ${body}`;
  }

  if (cleaned.startsWith("0")) {
    const body = cleaned.slice(1);
    if (body.length >= 7) {
      const part1 = body.slice(0, 3);
      const part2 = body.slice(3, 7);
      const part3 = body.slice(7);
      return `+62 ${part1}-${part2}${part3 ? `-${part3}` : ""}`;
    }
  }

  return trimmed;
}

/**
 * Derives clean, 2-letter alphanumeric initials for a customer avatar.
 * Strips brackets/punctuation so names like "Pengunjung (tongtji.com)" produce "PT" instead of "P(".
 */
export function getCustomerInitials(
  name?: string | null,
  phone?: string | null
): string {
  const isRealName =
    name &&
    name.trim().length > 0 &&
    name.toLowerCase() !== "qontak test" &&
    name.toLowerCase() !== "models::systemaccount";

  if (isRealName) {
    const cleanWords = name
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ""))
      .filter((w) => w.length > 0);

    if (cleanWords.length >= 2) {
      return `${cleanWords[0][0]}${cleanWords[1][0]}`.toUpperCase();
    }
    if (cleanWords.length === 1) {
      const word = cleanWords[0].replace(/[^a-zA-Z0-9]/g, "");
      if (word.length >= 2) return word.slice(0, 2).toUpperCase();
      if (word.length === 1) return word.toUpperCase();
    }
  }

  if (phone && isWebVisitorId(phone)) {
    return "WB";
  }

  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length >= 2) {
      return digits.slice(-2);
    }
  }

  return "WA";
}

/**
 * Derives clean, friendly display name for customer.
 * Ignores channel account names (such as "Qontak Test" or "Models::SystemAccount")
 * and falls back to formatted phone number.
 */
export function getCustomerDisplayName(customer?: {
  name?: string | null;
  phoneNumber?: string | null;
  accountUniqId?: string;
} | null): string {
  if (!customer) return "Pelanggan";
  const name = customer.name?.trim();
  if (
    name &&
    name.toLowerCase() !== "qontak test" &&
    name.toLowerCase() !== "models::systemaccount"
  ) {
    return name;
  }
  return formatPhoneNumber(customer.phoneNumber || customer.accountUniqId);
}

/**
 * Checks whether two Date objects represent the same calendar day (local time).
 */
export function isSameDay(d1: Date, d2: Date): boolean {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

/**
 * Formats a timestamp into an elegant date badge divider for chat streams.
 * e.g. "Today", "Yesterday", "Monday, Oct 26", or "Oct 26, 2025"
 */
export function formatDateDivider(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  if (isSameDay(date, now)) {
    return "Today";
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) {
    return "Yesterday";
  }

  const isCurrentYear = date.getFullYear() === now.getFullYear();
  if (isCurrentYear) {
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
