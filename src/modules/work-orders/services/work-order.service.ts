import { prisma } from "@/lib/prisma";
import {
  fetchDepartmentPics,
  createWorkOrder,
} from "@/integrations/home/adapter";
import type {
  HomeDepartment,
  HomePicItem,
  CreateHomeWorkOrderInput,
} from "@/integrations/home/types";
import { HOME_DISABLED_MESSAGE, isHomeIntegrationEnabled } from "@/integrations/home/client";
import { workOrderRepository } from "../repositories/work-order.repository";
import type {
  EscalateTicketInput,
  EscalateTicketResult,
  WorkOrderDTO,
} from "../types";
import { publishRealtimeEvent } from "@/realtime/publisher";
import { enqueueHomeWorkOrderRetry } from "@/jobs/producers";
import type { Prisma } from "@prisma/client";

function mapWorkOrderDTO(raw: {
  id: string;
  ticketId: string;
  homeWoId: string | null;
  department: string;
  picId: string;
  picName: string;
  picEmail: string | null;
  status: string;
  notes: string | null;
  resolutionNotes: string | null;
  escalatedById: number;
  retryCount: number;
  lastError: string | null;
  escalatedAt: Date;
  syncedAt: Date | null;
  ticket?: { ticketNumber: string };
  escalatedBy?: { name: string };
}): WorkOrderDTO {
  return {
    id: raw.id,
    ticketId: raw.ticketId,
    ticketNumber: raw.ticket?.ticketNumber || "",
    homeWoId: raw.homeWoId,
    department: raw.department as HomeDepartment,
    picId: raw.picId,
    picName: raw.picName,
    picEmail: raw.picEmail,
    status: raw.status as WorkOrderDTO["status"],
    notes: raw.notes,
    resolutionNotes: raw.resolutionNotes,
    escalatedById: raw.escalatedById,
    escalatedByName: raw.escalatedBy?.name || "Agent",
    retryCount: raw.retryCount,
    lastError: raw.lastError,
    escalatedAt: raw.escalatedAt.toISOString(),
    syncedAt: raw.syncedAt ? raw.syncedAt.toISOString() : null,
  };
}

export class WorkOrderService {
  /**
   * Fetch active PICs for the requested department from HOME.
   */
  async getDepartmentPics(department: HomeDepartment): Promise<HomePicItem[]> {
    if (!isHomeIntegrationEnabled()) {
      throw new Error(HOME_DISABLED_MESSAGE);
    }
    return fetchDepartmentPics(department);
  }

  /**
   * Escalate a CRM complaint ticket to HOME.
   * Enforces mandatory PIC selection and atomic database state progression.
   */
  async escalateTicket(
    input: EscalateTicketInput,
    actor: { id: number; name: string; email: string },
    options?: { skipAutoQueue?: boolean }
  ): Promise<EscalateTicketResult> {
    // 0. Integration is out of MVP: never escalate (or fake an escalation) while disabled
    if (!isHomeIntegrationEnabled()) {
      throw new Error(HOME_DISABLED_MESSAGE);
    }

    // 1. Mandatory PIC verification
    if (!input.picId || !input.picName || input.picId.trim().length === 0) {
      throw new Error("Pilihan PIC (Person In Charge) aktif wajib ditentukan sebelum eskalasi ke HOME.");
    }

    // 2. Fetch full ticket details with customer and attachments
    const ticket = await prisma.ticket.findUnique({
      where: { id: input.ticketId },
      include: {
        customer: true,
        attachments: true,
        workOrder: true,
      },
    });

    if (!ticket) {
      throw new Error(`Tiket dengan ID ${input.ticketId} tidak ditemukan.`);
    }

    // Only an in-progress ticket can be escalated (ticket lifecycle rules)
    if (ticket.status !== "IN_PROGRESS") {
      throw new Error("Hanya tiket berstatus In Progress yang dapat dieskalasi ke HOME.");
    }

    // 2b. Claim the escalation before calling HOME. The unique ticketId row is
    // the lock: a concurrent/double submit (or a retry racing a manual resend)
    // gets null here instead of creating a second Work Order in HOME.
    const claimed = await workOrderRepository.claimForEscalation({
      ticketId: ticket.id,
      department: input.department,
      picId: input.picId,
      picName: input.picName,
      picEmail: input.picEmail ?? null,
      notes: input.notes ?? null,
      escalatedById: actor.id,
    });
    if (!claimed) {
      return {
        success: false,
        message: "Eskalasi untuk tiket ini sedang diproses atau sudah terkirim ke HOME.",
      };
    }

    // Prepare accessible evidence links
    const evidenceUrls = ticket.attachments.map((att) => ({
      fileName: att.fileName,
      url: `/api/attachments/${att.id}/view`,
      mimeType: att.mimeType,
    }));

    // Form responses object
    const formResponses =
      ticket.formData && typeof ticket.formData === "object"
        ? (ticket.formData as Record<string, unknown>)
        : null;

    const payload: CreateHomeWorkOrderInput = {
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      category: ticket.category,
      title: ticket.title,
      description: ticket.title,
      department: input.department,
      picId: input.picId,
      picName: input.picName,
      customer: {
        id: ticket.customer.id,
        name: ticket.customer.name || "Customer",
        phone: ticket.customer.phoneNumber || undefined,
      },
      formResponses,
      evidenceUrls,
      originatingAgent: {
        id: actor.id,
        name: actor.name,
        email: actor.email,
      },
      notes: input.notes,
    };

    // 3. Dispatch to HOME API Adapter (outside any DB transaction).
    // Key is stable per attempt so HOME can deduplicate network-level retries.
    let homeResult: Awaited<ReturnType<typeof createWorkOrder>>;
    try {
      homeResult = await createWorkOrder(payload, {
        idempotencyKey: `wo-${ticket.id}-${claimed.retryCount}`,
      });
    } catch (err) {
      homeResult = {
        success: false,
        httpCode: 500,
        message: err instanceof Error ? err.message : "Gagal menghubungi HOME API.",
      };
    }

    if (homeResult.success && homeResult.woId) {
      // 4. Atomic Prisma transaction on confirmed HOME success
      const result = await prisma.$transaction(async (tx) => {
        const wo = await tx.workOrder.update({
          where: { ticketId: ticket.id },
          data: {
            homeWoId: homeResult.woId,
            status: "SUBMITTED",
            payload: payload as unknown as Prisma.InputJsonValue,
            homeResponse: (homeResult.rawResponse || {}) as unknown as Prisma.InputJsonValue,
            lastError: null,
            escalatedAt: new Date(),
          },
          include: {
            ticket: { select: { ticketNumber: true } },
            escalatedBy: { select: { name: true } },
          },
        });

        // Mark Ticket as ESCALATED (conditional: only from IN_PROGRESS)
        await tx.ticket.updateMany({
          where: { id: ticket.id, status: "IN_PROGRESS" },
          data: {
            status: "ESCALATED",
          },
        });

        // Add TicketActivity audit log
        await tx.ticketActivity.create({
          data: {
            ticketId: ticket.id,
            actorType: "AGENT",
            actorId: String(actor.id),
            actorName: actor.name,
            action: "ESCALATED",
            fromStatus: ticket.status,
            toStatus: "ESCALATED",
            notes: `Eskalasi ke HOME berhasil [Departemen: ${input.department}]. Ditugaskan kepada PIC: ${input.picName} (${homeResult.woId}).`,
          },
        });

        return wo;
      });

      // 5. Broadcast real-time update
      void publishRealtimeEvent({
        type: "ticket.updated",
        scope: `ticket:${ticket.id}`,
        entityId: ticket.id,
        payload: {
          ticketId: ticket.id,
          status: "ESCALATED",
          homeWoId: homeResult.woId,
        },
      });

      return {
        success: true,
        message: homeResult.message,
        homeWoId: homeResult.woId,
        workOrder: mapWorkOrderDTO(result),
      };
    } else {
      // 6. Release the claim as FAILED for observable manual & automatic BullMQ retry
      const failedWo = await workOrderRepository.markClaimFailed(
        ticket.id,
        homeResult.message || "Gagal menghubungi HOME API",
        payload as unknown as Prisma.InputJsonValue
      );

      if (!options?.skipAutoQueue) {
        void enqueueHomeWorkOrderRetry({
          ticketId: ticket.id,
          actor,
        });
      }

      return {
        success: false,
        message: homeResult.message || "Gagal mengirim eskalasi ke HOME API.",
        workOrder: mapWorkOrderDTO(failedWo),
      };
    }
  }

  /**
   * Handle inbound status update from HOME (Two-Way Sync).
   * Automatically resolves the CRM ticket when HOME completes the investigation.
   */
  async handleHomeStatusWebhook(payload: {
    woId: string;
    status: "IN_PROGRESS" | "RESOLVED" | "REJECTED";
    resolutionNotes?: string;
    resolvedAt?: string;
    investigatorName?: string;
  }): Promise<{ updated: boolean; message: string }> {
    const existing = await workOrderRepository.findByHomeWoId(payload.woId);
    if (!existing) {
      return {
        updated: false,
        message: `Work Order ${payload.woId} tidak ditemukan di sistem CRM.`,
      };
    }

    const newWoStatus = payload.status;
    const isCompleted = payload.status === "RESOLVED";

    // A finished work order is final: late/duplicate deliveries must not move it back
    if (existing.status === "RESOLVED" || existing.status === "REJECTED") {
      return {
        updated: false,
        message: `Work Order ${payload.woId} sudah final (${existing.status}); pembaruan diabaikan.`,
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.workOrder.update({
        where: { id: existing.id },
        data: {
          status: newWoStatus,
          resolutionNotes: payload.resolutionNotes || null,
          syncedAt: new Date(),
        },
      });

      if (isCompleted) {
        // Auto-resolve CRM ticket only from ESCALATED (lifecycle rules); a ticket
        // already resolved/closed by an agent is left untouched.
        const res = await tx.ticket.updateMany({
          where: { id: existing.ticketId, status: "ESCALATED" },
          data: {
            status: "RESOLVED",
            resolvedAt: payload.resolvedAt ? new Date(payload.resolvedAt) : new Date(),
          },
        });
        if (res.count === 0) return;

        await tx.ticketActivity.create({
          data: {
            ticketId: existing.ticketId,
            actorType: "SYSTEM",
            actorId: "system_home_sync",
            actorName: payload.investigatorName || "HOME Investigation System",
            action: "RESOLVED",
            fromStatus: "ESCALATED",
            toStatus: "RESOLVED",
            notes: `Investigasi HOME selesai [WO ID: ${payload.woId}]. Hasil: ${payload.resolutionNotes || "Selesai ditindaklanjuti."}`,
          },
        });
      }
    });

    void publishRealtimeEvent({
      type: "ticket.updated",
      scope: `ticket:${existing.ticketId}`,
      entityId: existing.ticketId,
      payload: {
        ticketId: existing.ticketId,
        status: isCompleted ? "RESOLVED" : "ESCALATED",
        homeWoId: payload.woId,
        woStatus: newWoStatus,
      },
    });

    return {
      updated: true,
      message: `Status Work Order ${payload.woId} berhasil disinkronisasi ke CRM (${newWoStatus}).`,
    };
  }

  /**
   * Get work order detail for a ticket.
   */
  async getWorkOrderByTicketId(ticketId: string): Promise<WorkOrderDTO | null> {
    const raw = await workOrderRepository.findByTicketId(ticketId);
    return raw ? mapWorkOrderDTO(raw) : null;
  }

  /**
   * Process a background BullMQ retry attempt for a failed HOME Work Order.
   * Idempotently skips if the ticket was already escalated (e.g., via manual retry).
   * Throws an Error if HOME API is still unreachable so BullMQ schedules the next backoff attempt.
   */
  async processQueuedRetry(
    ticketId: string,
    actor: { id: number; name: string; email: string }
  ): Promise<{
    skipped?: boolean;
    reason?: string;
    homeWoId?: string | null;
  }> {
    // Jobs queued before the integration was switched off complete as no-ops
    if (!isHomeIntegrationEnabled()) {
      return { skipped: true, reason: "home_integration_disabled" };
    }

    const existing = await workOrderRepository.findByTicketId(ticketId);
    if (!existing) {
      return { skipped: true, reason: "work_order_not_found" };
    }

    if (existing.homeWoId && existing.status !== "FAILED") {
      return {
        skipped: true,
        reason: "already_escalated",
        homeWoId: existing.homeWoId,
      };
    }

    const result = await this.escalateTicket(
      {
        ticketId: existing.ticketId,
        department: existing.department as HomeDepartment,
        picId: existing.picId,
        picName: existing.picName,
        picEmail: existing.picEmail || undefined,
        notes: existing.notes || undefined,
      },
      actor,
      { skipAutoQueue: true }
    );

    if (!result.success) {
      throw new Error(
        result.message || "HOME Work Order retry attempt failed"
      );
    }

    return {
      skipped: false,
      homeWoId: result.homeWoId,
    };
  }
}

export const workOrderService = new WorkOrderService();
