"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission, hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { ticketService } from "./services/ticket.service";
import {
  filterTicketSchema,
  updateTicketStatusSchema,
  updateTicketPrioritySchema,
  assignTicketSchema,
  addTicketActivityNoteSchema,
} from "./schemas/ticket.schema";
import type {
  ActionResponse,
  TicketDTO,
  TicketFilterInput,
  TicketMetricsDTO,
  PaginatedResult,
} from "./types";
import { prisma } from "@/lib/prisma";
import { formTemplateService } from "@/modules/forms/services/form-template.service";
import type { FormTemplateDTO } from "@/modules/forms/types";
import { submitCustomerFormSchema } from "@/modules/forms/schemas/form-submission.schema";
import { isHomeIntegrationEnabled } from "@/integrations/home/client";
import { customerFormService, CustomerFormError } from "./services/customer-form.service";

export async function listTicketsAction(
  input: TicketFilterInput = {}
): Promise<ActionResponse<PaginatedResult<TicketDTO>>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_READ,
    PERMISSIONS.TICKETS_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to view tickets." };
  }

  const parsed = filterTicketSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid filter parameters.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await ticketService.list(parsed.data);
    return { success: true, data: result };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load tickets." };
  }
}

export async function getTicketMetricsAction(): Promise<ActionResponse<TicketMetricsDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_READ,
    PERMISSIONS.TICKETS_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const metrics = await ticketService.getMetrics();
    return { success: true, data: metrics };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load ticket metrics." };
  }
}

export async function getTicketByIdAction(id: string): Promise<ActionResponse<TicketDTO | null>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_READ,
    PERMISSIONS.TICKETS_MANAGE,
    PERMISSIONS.CONVERSATIONS_READ,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const ticket = await ticketService.getById(id);
    return { success: true, data: ticket };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to retrieve ticket." };
  }
}

export async function getTicketsByCustomerIdAction(
  customerId: string
): Promise<ActionResponse<TicketDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_READ,
    PERMISSIONS.TICKETS_MANAGE,
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CONVERSATIONS_READ_ALL,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const tickets = await ticketService.getByCustomerId(customerId);
    return { success: true, data: tickets };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load customer tickets." };
  }
}

/**
 * UI capabilities for the ticket detail view. Display only — every mutation
 * re-checks permissions and lifecycle rules on the server.
 */
export async function getTicketCapabilitiesAction(): Promise<
  ActionResponse<{ homeEnabled: boolean; canManage: boolean; canReopenClosed: boolean; canEscalate: boolean }>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const [canManage, canAssign, canEscalate] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.TICKETS_MANAGE),
    hasPermission(session.userId, PERMISSIONS.TICKETS_ASSIGN),
    hasPermission(session.userId, PERMISSIONS.WORK_ORDERS_MANAGE),
  ]);
  const homeEnabled = isHomeIntegrationEnabled();

  return {
    success: true,
    data: {
      homeEnabled,
      canManage,
      canReopenClosed: canManage && canAssign,
      canEscalate: homeEnabled && canEscalate,
    },
  };
}

export async function updateTicketStatusAction(
  input: unknown
): Promise<ActionResponse<TicketDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.TICKETS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to manage tickets." };
  }

  const parsed = updateTicketStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    });

    // Supervisor (manage + assign) may reopen CLOSED tickets
    const canReopenClosed = await hasPermission(session.userId, PERMISSIONS.TICKETS_ASSIGN);

    const updated = await ticketService.updateStatus(
      parsed.data.ticketId,
      parsed.data.status,
      parsed.data.notes,
      {
        type: "AGENT",
        id: String(session.userId),
        name: user?.name || session.username,
      },
      { canReopenClosed }
    );

    revalidatePath("/tickets");
    return { success: true, data: updated, message: `Ticket status updated to ${parsed.data.status}.` };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update ticket status." };
  }
}

export async function updateTicketPriorityAction(
  input: unknown
): Promise<ActionResponse<TicketDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.TICKETS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  const parsed = updateTicketPrioritySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    });

    const updated = await ticketService.updatePriority(
      parsed.data.ticketId,
      parsed.data.priority,
      {
        type: "AGENT",
        id: String(session.userId),
        name: user?.name || session.username,
      }
    );

    revalidatePath("/tickets");
    return { success: true, data: updated, message: `Ticket priority updated to ${parsed.data.priority}.` };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update ticket priority." };
  }
}

export async function assignTicketAction(
  input: unknown
): Promise<ActionResponse<TicketDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_ASSIGN,
    PERMISSIONS.TICKETS_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  const parsed = assignTicketSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    });

    const updated = await ticketService.assign(
      parsed.data.ticketId,
      parsed.data.assignedAgentId,
      parsed.data.notes,
      {
        type: "AGENT",
        id: String(session.userId),
        name: user?.name || session.username,
      }
    );

    revalidatePath("/tickets");
    return { success: true, data: updated, message: "Ticket assigned successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to assign ticket." };
  }
}

export async function addTicketNoteAction(
  input: unknown
): Promise<ActionResponse<TicketDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_MANAGE,
    PERMISSIONS.TICKETS_READ,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  const parsed = addTicketActivityNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true },
    });

    const updated = await ticketService.addNote(
      parsed.data.ticketId,
      parsed.data.notes,
      {
        type: "AGENT",
        id: String(session.userId),
        name: user?.name || session.username,
      }
    );

    return { success: true, data: updated, message: "Internal note added." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to add note." };
  }
}

/**
 * Customer web chat submission action
 * Authorized by customer session token
 */
export async function submitCustomerFormAction(input: {
  sessionToken: string;
  templateId: string;
  formData: Record<string, unknown>;
  attachments?: {
    fileName: string;
    fileSize: number;
    mimeType: string;
    s3Key: string;
  }[];
}): Promise<ActionResponse<TicketDTO>> {
  const parsed = submitCustomerFormSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, message: "Data formulir tidak valid." };
  }

  try {
    const ticket = await customerFormService.submit(parsed.data);
    return {
      success: true,
      data: ticket,
      message: `Form submitted successfully. Ticket #${ticket.ticketNumber} created.`,
    };
  } catch (error) {
    if (error instanceof CustomerFormError) {
      return { success: false, message: error.message };
    }
    console.error("[submitCustomerFormAction]", error);
    return { success: false, message: "Gagal mengirimkan formulir. Silakan coba lagi." };
  }
}

/**
 * Customer web chat: get submitted form details and ticket for viewing read-only
 * Authorized by customer session token
 */
export async function getCustomerFormSubmissionAction(input: {
  sessionToken: string;
  templateId: string;
  ticketId?: string;
}): Promise<ActionResponse<{ ticket: TicketDTO; template: FormTemplateDTO }>> {
  if (!input.sessionToken || !input.sessionToken.trim()) {
    return { success: false, message: "Invalid session token." };
  }

  try {
    const room = await prisma.conversationRoom.findUnique({
      where: { sessionToken: input.sessionToken.trim() },
      include: {
        customerIdentity: true,
        sessions: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!room || !room.customerIdentity) {
      return { success: false, message: "Sesi percakapan tidak valid." };
    }

    const currentSession = room.sessions[0];
    const customer = room.customerIdentity;

    let ticket: TicketDTO | null = null;

    if (input.ticketId) {
      const found = await ticketService.getById(input.ticketId);
      if (found && found.customerId === customer.id) {
        ticket = found;
      }
    }

    if (!ticket) {
      // Find latest ticket by this customer for this template in the current session
      const ticketRecord = await prisma.ticket.findFirst({
        where: {
          customerId: customer.id,
          formTemplateId: input.templateId,
          ...(currentSession?.id ? { sessionId: currentSession.id } : {}),
        },
        orderBy: { createdAt: "desc" },
      });

      if (ticketRecord) {
        ticket = await ticketService.getById(ticketRecord.id);
      }
    }

    // Fallback: search across any session for this customer and template
    if (!ticket) {
      const ticketRecord = await prisma.ticket.findFirst({
        where: {
          customerId: customer.id,
          formTemplateId: input.templateId,
        },
        orderBy: { createdAt: "desc" },
      });

      if (ticketRecord) {
        ticket = await ticketService.getById(ticketRecord.id);
      }
    }

    if (!ticket) {
      return { success: false, message: "Data pengaduan formulir belum ditemukan." };
    }

    const template = await formTemplateService.getById(input.templateId);
    if (!template) {
      return { success: false, message: "Formulir tidak ditemukan." };
    }

    return {
      success: true,
      data: {
        ticket,
        template,
      },
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat data formulir." };
  }
}

