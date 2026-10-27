/**
 * Format raw phone number into human-readable WhatsApp international format.
 * e.g. 6285156106221 -> +62 851-5610-6221
 */
export function formatPhoneNumber(raw?: string | null): string {
  if (!raw) return "Pelanggan";
  const cleaned = raw.replace(/\D/g, "");
  if (!cleaned) return raw;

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

  return raw;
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
 * e.g. "Hari ini", "Kemarin", "Senin, 26 Oktober", or "26 Oktober 2025"
 */
export function formatDateDivider(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  if (isSameDay(date, now)) {
    return "Hari ini";
  }

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameDay(date, yesterday)) {
    return "Kemarin";
  }

  const isCurrentYear = date.getFullYear() === now.getFullYear();
  if (isCurrentYear) {
    return date.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

