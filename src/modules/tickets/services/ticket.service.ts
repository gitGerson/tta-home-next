import { ticketRepository, type TicketWithDetails } from "../repositories/ticket.repository";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { publishRealtimeEvent } from "@/realtime/publisher";
import type {
  TicketDTO,
  TicketAttachmentDTO,
  TicketActivityDTO,
  TicketFilterInput,
  TicketMetricsDTO,
  PaginatedResult,
} from "../types";
import type { TicketStatus, TicketPriority, Prisma } from "@prisma/client";
import type { FormFieldDefinition } from "@/modules/forms/types";
import { checkTicketTransition, isReopen } from "../status-rules";

async function mapAttachmentDTO(raw: {
  id: string;
  ticketId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  s3Key: string;
  createdAt: Date;
}): Promise<TicketAttachmentDTO> {
  let downloadUrl: string | undefined;
  try {
    downloadUrl = await storageAdapter.getSignedDownloadUrl(raw.s3Key, 3600); // 1 hour signed URL
  } catch {
    // If S3 credentials are local/mocked, fallback to API proxy or empty
    downloadUrl = `/api/conversations/media?key=${encodeURIComponent(raw.s3Key)}`;
  }

  return {
    id: raw.id,
    ticketId: raw.ticketId,
    fileName: raw.fileName,
    fileSize: raw.fileSize,
    mimeType: raw.mimeType,
    s3Key: raw.s3Key,
    downloadUrl,
    createdAt: raw.createdAt.toISOString(),
  };
}

async function mapTicketDTO(raw: TicketWithDetails): Promise<TicketDTO> {
  const attachments = raw.attachments
    ? await Promise.all(raw.attachments.map(mapAttachmentDTO))
    : [];

  const activities: TicketActivityDTO[] = (raw.activities || []).map((act) => ({
    id: act.id,
    ticketId: act.ticketId,
    actorType: act.actorType as "AGENT" | "CUSTOMER" | "SYSTEM",
    actorId: act.actorId,
    actorName: act.actorName,
    action: act.action,
    fromStatus: act.fromStatus as TicketDTO["status"] | null,
    toStatus: act.toStatus as TicketDTO["status"] | null,
    notes: act.notes,
    createdAt: act.createdAt.toISOString(),
  }));

  return {
    id: raw.id,
    ticketNumber: raw.ticketNumber,
    customerId: raw.customerId,
    customerName: raw.customer?.name || "Unknown Customer",
    customerPhone: raw.customer?.phoneNumber || null,
    sessionId: raw.sessionId,
    formTemplateId: raw.formTemplateId,
    formTemplateTitle: raw.formTemplate?.title || null,
    formFields: Array.isArray(raw.formTemplate?.fields)
      ? (raw.formTemplate.fields as unknown as FormFieldDefinition[])
      : null,
    category: raw.category,
    title: raw.title,
    status: raw.status as TicketDTO["status"],
    priority: raw.priority as TicketDTO["priority"],
    formData: (raw.formData as Record<string, unknown>) || {},
    assignedAgentId: raw.assignedAgentId,
    assignedAgentName: raw.assignedAgent?.name || null,
    resolvedAt: raw.resolvedAt ? raw.resolvedAt.toISOString() : null,
    closedAt: raw.closedAt ? raw.closedAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
    attachments,
    activities,
  };
}

export const ticketService = {
  async list(filter: TicketFilterInput = {}): Promise<PaginatedResult<TicketDTO>> {
    const result = await ticketRepository.findMany(filter);
    const dtos = await Promise.all(result.data.map(mapTicketDTO));
    return {
      ...result,
      data: dtos,
    };
  },

  async getById(id: string): Promise<TicketDTO | null> {
    const raw = await ticketRepository.findById(id);
    return raw ? await mapTicketDTO(raw) : null;
  },

  async getByTicketNumber(ticketNumber: string): Promise<TicketDTO | null> {
    const raw = await ticketRepository.findByTicketNumber(ticketNumber);
    return raw ? await mapTicketDTO(raw) : null;
  },

  async getByCustomerId(customerId: string): Promise<TicketDTO[]> {
    const list = await ticketRepository.findByCustomerId(customerId);
    return Promise.all(list.map(mapTicketDTO));
  },

  async getMetrics(): Promise<TicketMetricsDTO> {
    return ticketRepository.countMetrics();
  },

  async create(data: {
    customerId: string;
    sessionId?: string | null;
    formTemplateId?: string | null;
    category?: string;
    title: string;
    priority?: TicketPriority;
    formData: Record<string, unknown>;
    assignedAgentId?: number | null;
    attachments?: {
      fileName: string;
      fileSize: number;
      mimeType: string;
      s3Key: string;
    }[];
    actor: {
      type: "CUSTOMER" | "AGENT" | "SYSTEM";
      id?: string | null;
      name: string;
    };
  }): Promise<TicketDTO> {
    // Ticket number is allocated atomically inside the create transaction
    const created = await ticketRepository.create({
      customerId: data.customerId,
      sessionId: data.sessionId,
      formTemplateId: data.formTemplateId,
      category: data.category || "GENERAL",
      title: data.title,
      priority: data.priority || "MEDIUM",
      formData: data.formData as unknown as Prisma.InputJsonValue,
      assignedAgentId: data.assignedAgentId,
      attachments: data.attachments,
      activity: {
        actorType: data.actor.type,
        actorId: data.actor.id,
        actorName: data.actor.name,
        action: "CREATED",
      },
    });

    const dto = await mapTicketDTO(created);

    // Broadcast WebSocket events to general tickets list and customer context
    await Promise.all([
      publishRealtimeEvent<TicketDTO>({
        type: "ticket.created",
        scope: "tickets:list",
        entityId: dto.id,
        payload: dto,
      }),
      publishRealtimeEvent<TicketDTO>({
        type: "ticket.created",
        scope: `customer:${dto.customerId}:tickets`,
        entityId: dto.id,
        payload: dto,
      }),
      dto.sessionId
        ? publishRealtimeEvent<TicketDTO>({
            type: "ticket.created",
            scope: `session:${dto.sessionId}`,
            entityId: dto.id,
            payload: dto,
          })
        : Promise.resolve(),
    ]);

    return dto;
  },

  async updateStatus(
    id: string,
    status: TicketStatus,
    notes?: string,
    actor: {
      type: "AGENT" | "SYSTEM";
      id?: string | null;
      name: string;
    } = { type: "SYSTEM", name: "System" },
    options: { system?: boolean; canReopenClosed?: boolean } = {}
  ): Promise<TicketDTO> {
    const existing = await ticketRepository.findById(id);
    if (!existing) {
      throw new Error("Ticket not found.");
    }

    if (existing.status === status) {
      return mapTicketDTO(existing);
    }

    // Lifecycle rules are enforced here, not only by the UI button order
    const check = checkTicketTransition(existing.status, status, {
      system: options.system,
      canReopenClosed: options.canReopenClosed,
      notes,
    });
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const reopen = isReopen(existing.status, status);
    const updated = await ticketRepository.updateStatus(id, status, {
      actorType: actor.type,
      actorId: actor.id,
      actorName: actor.name,
      fromStatus: existing.status,
      toStatus: status,
      action: reopen ? "REOPENED" : "STATUS_CHANGE",
      notes: notes || `Status changed from ${existing.status} to ${status}`,
    });
    if (!updated) {
      // Another agent changed the status between our read and write
      throw new Error("Status tiket telah berubah oleh pengguna lain. Muat ulang tiket lalu coba lagi.");
    }

    const dto = await mapTicketDTO(updated);

    await Promise.all([
      publishRealtimeEvent<TicketDTO>({
        type: "ticket.updated",
        scope: "tickets:list",
        entityId: dto.id,
        payload: dto,
      }),
      publishRealtimeEvent<TicketDTO>({
        type: "ticket.updated",
        scope: `customer:${dto.customerId}:tickets`,
        entityId: dto.id,
        payload: dto,
      }),
      dto.sessionId
        ? publishRealtimeEvent<TicketDTO>({
            type: "ticket.updated",
            scope: `session:${dto.sessionId}`,
            entityId: dto.id,
            payload: dto,
          })
        : Promise.resolve(),
    ]);

    return dto;
  },

  async updatePriority(
    id: string,
    priority: TicketPriority,
    actor: {
      type: "AGENT" | "SYSTEM";
      id?: string | null;
      name: string;
    }
  ): Promise<TicketDTO> {
    const existing = await ticketRepository.findById(id);
    if (!existing) {
      throw new Error("Ticket not found.");
    }

    const updated = await ticketRepository.updatePriority(id, priority, {
      actorType: actor.type,
      actorId: actor.id,
      actorName: actor.name,
      notes: `Priority changed from ${existing.priority} to ${priority}`,
    });

    const dto = await mapTicketDTO(updated);

    await publishRealtimeEvent<TicketDTO>({
      type: "ticket.updated",
      scope: "tickets:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async assign(
    id: string,
    assignedAgentId: number | null,
    notes?: string,
    actor: {
      type: "AGENT" | "SYSTEM";
      id?: string | null;
      name: string;
    } = { type: "SYSTEM", name: "System" }
  ): Promise<TicketDTO> {
    const existing = await ticketRepository.findById(id);
    if (!existing) {
      throw new Error("Ticket not found.");
    }

    const updated = await ticketRepository.assign(id, assignedAgentId, {
      actorType: actor.type,
      actorId: actor.id,
      actorName: actor.name,
      notes: notes || `Ticket assigned to agent ID ${assignedAgentId ?? "unassigned"}`,
    });

    const dto = await mapTicketDTO(updated);

    await publishRealtimeEvent<TicketDTO>({
      type: "ticket.updated",
      scope: "tickets:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async addNote(
    id: string,
    notes: string,
    actor: {
      type: "AGENT" | "SYSTEM";
      id?: string | null;
      name: string;
    }
  ): Promise<TicketDTO> {
    const updated = await ticketRepository.addActivityNote(id, {
      actorType: actor.type,
      actorId: actor.id,
      actorName: actor.name,
      notes,
    });

    const dto = await mapTicketDTO(updated);

    await publishRealtimeEvent<TicketDTO>({
      type: "ticket.updated",
      scope: "tickets:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },
};

