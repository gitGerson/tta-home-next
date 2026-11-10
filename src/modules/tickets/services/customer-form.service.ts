import { prisma } from "@/lib/prisma";
import { publishRealtimeEvent } from "@/realtime/publisher";
import { checkRateLimit } from "@/infrastructure/redis/rate-limiter";
import { formTemplateService } from "@/modules/forms/services/form-template.service";
import { buildFormSubmissionSchema, type SubmitCustomerFormInput } from "@/modules/forms/schemas/form-submission.schema";
import { chatbotRuntimeService } from "@/modules/chatbot/services/chatbot-runtime.service";
import { mediaAccessService } from "@/modules/conversations/services/media-access.service";
import { tncService, evaluateSessionConsent } from "@/modules/conversations/services/tnc.service";
import { ticketService } from "./ticket.service";
import type { TicketDTO } from "../types";

/** Error safe to show to the customer. */
export class CustomerFormError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerFormError";
  }
}

export const customerFormService = {
  /**
   * Customer web-chat form submission (authorized by the opaque room token).
   * Validates: active template, consent gate, answers vs template definition,
   * and evidence ownership (each file must be this room's own upload).
   */
  async submit(input: SubmitCustomerFormInput): Promise<TicketDTO> {
    const room = await prisma.conversationRoom.findUnique({
      where: { sessionToken: input.sessionToken },
      include: {
        customerIdentity: true,
        sessions: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!room || !room.customerIdentity) {
      throw new CustomerFormError("Invalid or expired session. Please refresh your chat.");
    }

    const rateLimit = await checkRateLimit({
      key: `form-submit:${room.id}`,
      limit: 5,
      windowSeconds: 600,
    });
    if (!rateLimit.success) {
      throw new CustomerFormError("Terlalu banyak pengiriman formulir. Silakan coba lagi nanti.");
    }

    const currentSession = room.sessions[0] ?? null;
    const customer = room.customerIdentity;

    // Consent gate (T&C / Privacy Policy) must be satisfied for the current session
    const tncConfig = await tncService.getTncConfig();
    const hasConsent = evaluateSessionConsent({
      tncIsActive: tncConfig.isActive,
      hasAcceptedConsent: customer.hasAcceptedConsent,
      consentAcceptedAt: customer.consentAcceptedAt,
      latestSession: currentSession
        ? { status: currentSession.status, createdAt: currentSession.createdAt }
        : null,
    });
    if (!hasConsent) {
      throw new CustomerFormError("Silakan setujui Syarat & Ketentuan terlebih dahulu.");
    }

    const template = await formTemplateService.getById(input.templateId);
    if (!template || !template.isActive) {
      throw new CustomerFormError("Formulir tidak tersedia.");
    }

    // Answers validated against the template definition (unknown keys stripped)
    const answers = buildFormSubmissionSchema(template.fields).safeParse(input.formData);
    if (!answers.success) {
      throw new CustomerFormError(answers.error.issues[0]?.message || "Isian formulir tidak valid.");
    }

    // Evidence: only this room's own customer uploads; metadata taken from DB
    const fileFieldCount = template.fields.filter((f) => f.type === "FILE").length;
    const rawAttachments = input.attachments ?? [];
    if (rawAttachments.length > Math.max(fileFieldCount, 0)) {
      throw new CustomerFormError("Jumlah lampiran melebihi kolom file pada formulir.");
    }
    let verified: Awaited<ReturnType<typeof mediaAccessService.verifyCustomerAttachments>>;
    try {
      verified = await mediaAccessService.verifyCustomerAttachments(
        room.id,
        rawAttachments.map((a) => ({ key: a.s3Key }))
      );
    } catch (err) {
      throw new CustomerFormError(err instanceof Error ? err.message : "Lampiran tidak valid.");
    }
    for (const field of template.fields) {
      if (field.type === "FILE" && field.required && verified.length === 0) {
        throw new CustomerFormError(`Kolom "${field.label}" wajib diisi.`);
      }
    }

    const customerName = customer.name || "Customer";
    const ticket = await ticketService.create({
      customerId: customer.id,
      sessionId: currentSession?.id || null,
      formTemplateId: template.id,
      category: template.category,
      title: `${template.title} - ${customerName}`,
      priority: "MEDIUM",
      formData: answers.data,
      assignedAgentId: currentSession?.assignedAgentId,
      attachments: verified.map((att) => ({
        fileName: att.fileName,
        fileSize: att.fileSize,
        mimeType: att.mimeType,
        s3Key: att.key,
      })),
      actor: {
        type: "CUSTOMER",
        id: customer.id,
        name: customerName,
      },
    });

    if (currentSession) {
      const formSubmittedMsg = await prisma.message.create({
        data: {
          sessionId: currentSession.id,
          senderType: "SYSTEM",
          senderId: customer.id,
          content: `Customer submitted form "${template.title}". Ticket #${ticket.ticketNumber} created.`,
          metadata: {
            type: "FORM_SUBMISSION",
            ticketId: ticket.id,
            ticketNumber: ticket.ticketNumber,
            formTemplateId: template.id,
          },
        },
      });

      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${currentSession.id}`,
        entityId: formSubmittedMsg.id,
        payload: {
          id: formSubmittedMsg.id,
          sessionId: formSubmittedMsg.sessionId,
          senderType: formSubmittedMsg.senderType,
          senderId: formSubmittedMsg.senderId,
          content: formSubmittedMsg.content,
          mediaUrl: null,
          metadata: formSubmittedMsg.metadata,
          readAt: null,
          createdAt: formSubmittedMsg.createdAt.toISOString(),
        },
      });

      // Post-form chatbot handling (RESOLVE, ASSIGN, or advance to next node)
      await chatbotRuntimeService.handleFormSubmission(currentSession.id, template.id);
    }

    return ticket;
  },
};
