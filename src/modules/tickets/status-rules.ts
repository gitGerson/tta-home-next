/**
 * Ticket lifecycle rules shared by the server (authoritative) and the UI
 * (which only renders the allowed next steps). No server-only imports.
 *
 * NEW -> IN_PROGRESS -> RESOLVED -> CLOSED
 *            \-> ESCALATED -> RESOLVED      (HOME integration only)
 * Reopen: RESOLVED -> IN_PROGRESS (note required)
 *         CLOSED   -> IN_PROGRESS (supervisor + note required)
 */
export type TicketStatusValue = "NEW" | "IN_PROGRESS" | "ESCALATED" | "RESOLVED" | "CLOSED";

export const TICKET_TRANSITIONS: Record<TicketStatusValue, TicketStatusValue[]> = {
  NEW: ["IN_PROGRESS"],
  IN_PROGRESS: ["RESOLVED", "ESCALATED"],
  ESCALATED: ["RESOLVED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: ["IN_PROGRESS"],
};

/** ESCALATED is set only by the work-order service after HOME confirms creation. */
export const SYSTEM_ONLY_TARGETS: TicketStatusValue[] = ["ESCALATED"];

export function isReopen(from: TicketStatusValue, to: TicketStatusValue): boolean {
  return (from === "RESOLVED" || from === "CLOSED") && to === "IN_PROGRESS";
}

export interface TransitionContext {
  /** Internal system path (work-order service / HOME sync). */
  system?: boolean;
  /** Supervisor capability: tickets.manage + tickets.assign. */
  canReopenClosed?: boolean;
  /** Note supplied with the change. */
  notes?: string | null;
}

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

export function checkTicketTransition(
  from: TicketStatusValue,
  to: TicketStatusValue,
  ctx: TransitionContext = {}
): TransitionCheck {
  if (from === to) return { ok: false, reason: "Tiket sudah berada pada status tersebut." };

  if (!TICKET_TRANSITIONS[from]?.includes(to)) {
    return { ok: false, reason: `Perubahan status ${from} → ${to} tidak diizinkan.` };
  }

  if (SYSTEM_ONLY_TARGETS.includes(to) && !ctx.system) {
    return { ok: false, reason: "Status Escalated hanya dapat diatur melalui eskalasi Work Order HOME." };
  }

  if (isReopen(from, to)) {
    if (!ctx.notes || !ctx.notes.trim()) {
      return { ok: false, reason: "Alasan wajib diisi untuk membuka kembali tiket." };
    }
    if (from === "CLOSED" && !ctx.canReopenClosed && !ctx.system) {
      return { ok: false, reason: "Hanya supervisor yang dapat membuka kembali tiket yang sudah ditutup." };
    }
  }

  return { ok: true };
}

/**
 * Next statuses an agent may pick in the UI (system-only targets removed;
 * CLOSED reopen only for supervisors; ESCALATED handled by the escalate flow).
 */
export function getManualNextStatuses(
  from: TicketStatusValue,
  opts: { canReopenClosed?: boolean } = {}
): TicketStatusValue[] {
  return (TICKET_TRANSITIONS[from] || []).filter((to) => {
    if (SYSTEM_ONLY_TARGETS.includes(to)) return false;
    if (from === "CLOSED" && to === "IN_PROGRESS" && !opts.canReopenClosed) return false;
    return true;
  });
}
