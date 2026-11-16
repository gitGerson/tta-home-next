"use client";

import { useState, useEffect } from "react";
import {
  Flex,
  Box,
  Text,
  Badge,
  Button,
  TextArea,
  Select,
  Callout,
  Separator,
  Avatar,
} from "@radix-ui/themes";
import {
  Ticket,
  Clock,
  User,
  Phone,
  FileText,
  Paperclip,
  AlertCircle,
  ArrowRight,
  ExternalLink,
  Send,
  Loader2,
  Building2,
  CheckCircle2,
  RotateCcw,
  Download,
  Copy,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  updateTicketStatusAction,
  updateTicketPriorityAction,
  addTicketNoteAction,
  getTicketCapabilitiesAction,
} from "../actions";
import { getManualNextStatuses, isReopen } from "../status-rules";
import { EscalateToHomeModal } from "@/modules/work-orders/components/EscalateToHomeModal";
import { getWorkOrderDetailsAction } from "@/modules/work-orders/actions";
import type { WorkOrderDTO } from "@/modules/work-orders/types";
import type { TicketDTO, TicketStatusType, TicketPriorityType } from "../types";
import { buildFormAnswerRows, buildFormAnswerText } from "../utils/form-answers";
import { getCustomerInitials, formatPhoneNumber } from "@/modules/conversations/utils/format";
import { copyTextToClipboard } from "@/lib/clipboard";

// Inline PDF preview hidden for now; Download PDF stays available.
const SHOW_PDF_PREVIEW = false;

interface TicketDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: TicketDTO | null;
  onTicketUpdated?: (updated: TicketDTO) => void;
}

const STATUS_CONFIG: Record<
  TicketStatusType,
  { label: string; color: "blue" | "amber" | "purple" | "green" | "gray" }
> = {
  NEW: { label: "New", color: "blue" },
  IN_PROGRESS: { label: "In Progress", color: "amber" },
  ESCALATED: { label: "Escalated to HOME", color: "purple" },
  RESOLVED: { label: "Resolved", color: "green" },
  CLOSED: { label: "Closed", color: "gray" },
};

// Button presentation for each manual target status (allowed targets come from status-rules)
const NEXT_STATUS_BUTTON: Record<
  TicketStatusType,
  { label: string; buttonColor: "amber" | "purple" | "green" | "gray" }
> = {
  NEW: { label: "New", buttonColor: "gray" },
  IN_PROGRESS: { label: "In Progress", buttonColor: "amber" },
  ESCALATED: { label: "Escalate to HOME", buttonColor: "purple" },
  RESOLVED: { label: "Resolve", buttonColor: "green" },
  CLOSED: { label: "Close Ticket", buttonColor: "gray" },
};

type TicketCapabilities = {
  homeEnabled: boolean;
  canManage: boolean;
  canReopenClosed: boolean;
  canEscalate: boolean;
};

const NO_CAPABILITIES: TicketCapabilities = {
  homeEnabled: false,
  canManage: false,
  canReopenClosed: false,
  canEscalate: false,
};

/** Work orders created while HOME ran in mock mode never reached HOME. */
function isSimulatedWorkOrder(homeWoId: string | null): boolean {
  return Boolean(homeWoId && homeWoId.startsWith("WO-HOME-"));
}

export function TicketDetailModal({
  open,
  onOpenChange,
  ticket,
  onTicketUpdated,
}: TicketDetailModalProps) {
  const [currentTicket, setCurrentTicket] = useState<TicketDTO | null>(ticket);
  const [noteText, setNoteText] = useState("");
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<TicketStatusType | null>(null);
  const [pendingPriority, setPendingPriority] = useState<TicketPriorityType | null>(null);
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [workOrder, setWorkOrder] = useState<WorkOrderDTO | null>(null);
  const [caps, setCaps] = useState<TicketCapabilities>(NO_CAPABILITIES);
  const [reopenNote, setReopenNote] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  const handleCopySubmittedData = async () => {
    if (!currentTicket) return;
    const ok = await copyTextToClipboard(
      buildFormAnswerText(
        currentTicket.formData,
        currentTicket.formFields,
        currentTicket.formTemplateTitle || currentTicket.title
      )
    );
    setCopyState(ok ? "copied" : "failed");
    setTimeout(() => setCopyState("idle"), 2000);
  };

  // Server-provided capabilities (display only; the server re-checks every change)
  useEffect(() => {
    let isMounted = true;
    getTicketCapabilitiesAction()
      .then((res) => {
        if (isMounted && res.success && res.data) setCaps(res.data);
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync state with incoming prop
  const [prevTicket, setPrevTicket] = useState(ticket);
  if (ticket !== prevTicket) {
    setPrevTicket(ticket);
    setCurrentTicket(ticket);
    setErrorMessage(null);
  }

  // Fetch Work Order detail if applicable
  useEffect(() => {
    if (!currentTicket?.id) {
      setWorkOrder(null);
      return;
    }

    let isMounted = true;
    getWorkOrderDetailsAction(currentTicket.id)
      .then((res) => {
        if (isMounted) {
          if (res.success && res.data) {
            setWorkOrder(res.data);
          } else {
            setWorkOrder(null);
          }
        }
      })
      .catch(() => {
        if (isMounted) setWorkOrder(null);
      });

    return () => {
      isMounted = false;
    };
  }, [currentTicket?.id, currentTicket?.status]);

  if (!currentTicket) return null;

  const pendingIsReopen = pendingStatus ? isReopen(currentTicket.status, pendingStatus) : false;

  const handleStatusChange = async (newStatus: TicketStatusType, notes?: string) => {
    if (newStatus === currentTicket.status) return;
    setIsUpdatingStatus(true);
    setErrorMessage(null);
    try {
      const res = await updateTicketStatusAction({
        ticketId: currentTicket.id,
        status: newStatus,
        ...(notes ? { notes } : {}),
      });

      if (res.success && res.data) {
        setCurrentTicket(res.data);
        onTicketUpdated?.(res.data);
      } else {
        setErrorMessage(res.message || "Failed to update status.");
      }
    } catch {
      setErrorMessage("An unexpected error occurred while updating status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handlePriorityChange = async (newPriority: TicketPriorityType) => {
    if (newPriority === currentTicket.priority) return;
    setErrorMessage(null);
    try {
      const res = await updateTicketPriorityAction({
        ticketId: currentTicket.id,
        priority: newPriority,
      });

      if (res.success && res.data) {
        setCurrentTicket(res.data);
        onTicketUpdated?.(res.data);
      } else {
        setErrorMessage(res.message || "Failed to update priority.");
      }
    } catch {
      setErrorMessage("Failed to update ticket priority.");
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;

    setIsSubmittingNote(true);
    setErrorMessage(null);
    try {
      const res = await addTicketNoteAction({
        ticketId: currentTicket.id,
        notes: noteText.trim(),
      });

      if (res.success && res.data) {
        setCurrentTicket(res.data);
        onTicketUpdated?.(res.data);
        setNoteText("");
      } else {
        setErrorMessage(res.message || "Failed to add internal note.");
      }
    } catch {
      setErrorMessage("Failed to add internal note.");
    } finally {
      setIsSubmittingNote(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" className="flex items-center gap-3">
          <Ticket size={20} className="text-emerald-600 shrink-0 mr-1" />
          <span className="font-mono font-bold tracking-tight">{currentTicket.ticketNumber}</span>
          <Badge
            size="2"
            color={STATUS_CONFIG[currentTicket.status].color}
            variant="soft"
            className="ml-1"
          >
            {STATUS_CONFIG[currentTicket.status].label}
          </Badge>
        </Flex>
      }
      description={`Customer inquiry & ticket opened on ${new Date(
        currentTicket.createdAt
      ).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      })}`}
      maxWidth="840px"
      footer={
        <Flex justify="between" align="center" wrap="wrap" gap="2" className="w-full">
          <Flex gap="2" align="center">
            {SHOW_PDF_PREVIEW && (
              <Button
                variant="soft"
                color="jade"
                asChild
                className="cursor-pointer"
              >
                <a
                  href={`/api/tickets/${currentTicket.id}/pdf?inline=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={14} />
                  <span>Preview PDF</span>
                </a>
              </Button>
            )}
            <Button
              variant="solid"
              color="jade"
              asChild
              className="cursor-pointer"
            >
              <a
                href={`/api/tickets/${currentTicket.id}/pdf`}
                download={`Ticket-${currentTicket.ticketNumber}.pdf`}
              >
                <Download size={14} />
                <span>Download PDF</span>
              </a>
            </Button>
            <Button
              variant="soft"
              color={copyState === "failed" ? "red" : "jade"}
              className="cursor-pointer"
              disabled={Object.keys(currentTicket.formData || {}).length === 0}
              onClick={handleCopySubmittedData}
              title="Copy submitted form data as text"
            >
              {copyState === "copied" ? <CheckCircle2 size={14} /> : <Copy size={14} />}
              <span>
                {copyState === "copied" ? "Copied" : copyState === "failed" ? "Failed" : "Copy"}
              </span>
            </Button>
          </Flex>

          <Button
            variant="soft"
            color="gray"
            onClick={() => onOpenChange(false)}
            className="cursor-pointer"
          >
            Close
          </Button>
        </Flex>
      }
    >
      <Box className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
        {errorMessage && (
          <Callout.Root color="red" size="1">
            <Callout.Icon>
              <AlertCircle size={14} />
            </Callout.Icon>
            <Callout.Text>{errorMessage}</Callout.Text>
          </Callout.Root>
        )}

        {/* Top Control Bar: Status & Priority Quick Change */}
        <Flex
          justify="between"
          align="center"
          wrap="wrap"
          gap="2"
          className="p-3 bg-neutral-50 border border-neutral-200 rounded-lg"
        >
          <Flex align="center" gap="2">
            <label className="text-xs font-semibold text-neutral-600">
              Status:
            </label>
            <Badge
              size="2"
              variant="soft"
              color={STATUS_CONFIG[currentTicket.status].color}
              className="font-bold uppercase tracking-wider px-2"
            >
              {STATUS_CONFIG[currentTicket.status].label}
            </Badge>

            {/* Allowed next steps (shared lifecycle rules; server re-validates) */}
            {caps.canManage &&
              getManualNextStatuses(currentTicket.status, {
                canReopenClosed: caps.canReopenClosed,
              }).map((next) => {
                const reopen = isReopen(currentTicket.status, next);
                const view = NEXT_STATUS_BUTTON[next];
                return (
                  <Button
                    key={next}
                    size="1"
                    variant={reopen ? "soft" : "surface"}
                    color={reopen ? "gray" : view.buttonColor}
                    className="cursor-pointer font-medium text-xs ml-1 shadow-2xs"
                    disabled={isUpdatingStatus}
                    onClick={() => {
                      setReopenNote("");
                      setPendingStatus(next);
                    }}
                  >
                    {reopen ? <RotateCcw size={12} className="mr-1" /> : <ArrowRight size={12} className="mr-1" />}
                    {reopen ? "Reopen" : view.label}
                  </Button>
                );
              })}

            {/* Escalation only when the HOME integration is enabled */}
            {caps.canEscalate && currentTicket.status === "IN_PROGRESS" && !workOrder && (
              <Button
                size="1"
                variant="soft"
                color="purple"
                className="cursor-pointer font-medium text-xs ml-1"
                onClick={() => setIsEscalateModalOpen(true)}
              >
                <Building2 size={12} className="mr-1" />
                Escalate to HOME
              </Button>
            )}
          </Flex>

          <Flex align="center" gap="2">
            <label className="text-xs font-semibold text-neutral-600">
              Priority:
            </label>
            <Select.Root
              size="1"
              value={currentTicket.priority}
              onValueChange={(val) => {
                const next = val as TicketPriorityType;
                if (next !== currentTicket.priority) {
                  setPendingPriority(next);
                }
              }}
            >
              <Select.Trigger
                variant="soft"
                radius="full"
                color={
                  currentTicket.priority === "URGENT"
                    ? "red"
                    : currentTicket.priority === "HIGH"
                    ? "amber"
                    : currentTicket.priority === "MEDIUM"
                    ? "blue"
                    : "gray"
                }
                className="cursor-pointer font-bold uppercase text-[10px] tracking-wider px-2"
              />
              <Select.Content>
                <Select.Item value="LOW">LOW</Select.Item>
                <Select.Item value="MEDIUM">MEDIUM</Select.Item>
                <Select.Item value="HIGH">HIGH</Select.Item>
                <Select.Item value="URGENT">URGENT</Select.Item>
              </Select.Content>
            </Select.Root>
          </Flex>

          <Flex align="center" gap="2">
            <label className="text-xs font-semibold text-neutral-600">
              Category:
            </label>
            <Badge
              size="1"
              color={
                currentTicket.category === "PRODUK"
                  ? "indigo"
                  : currentTicket.category === "KULINER"
                  ? "orange"
                  : "gray"
              }
              variant="soft"
            >
              {currentTicket.category}
            </Badge>
          </Flex>

          <Flex align="center" gap="1" className="text-xs text-neutral-600">
            <User size={13} />
            <span>
              Assigned:{" "}
              <strong>
                {currentTicket.assignedAgentName || "Unassigned"}
              </strong>
            </span>
          </Flex>
        </Flex>

        {/* 2-Column Overview: Customer Info & Ticket Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Customer Card */}
          <Box className="p-3 bg-white border border-neutral-200 rounded-lg space-y-2">
            <Text size="2" weight="bold" className="text-neutral-800 block">
              Customer Information
            </Text>
            <Flex align="center" gap="2">
              <Avatar
                size="2"
                fallback={getCustomerInitials(currentTicket.customerName, currentTicket.customerPhone)}
                className="shrink-0"
                color="jade"
              />
              <Box>
                <Text size="2" weight="medium" className="text-neutral-900 block">
                  {currentTicket.customerName}
                </Text>
                {currentTicket.customerPhone && (
                  <Flex align="center" gap="1" className="text-xs text-neutral-500">
                    <Phone size={12} />
                    <span className="truncate max-w-[180px]" title={currentTicket.customerPhone}>
                      {formatPhoneNumber(currentTicket.customerPhone)}
                    </span>
                  </Flex>
                )}
              </Box>
            </Flex>
          </Box>

          {/* Form Template Link */}
          <Box className="p-3 bg-white border border-neutral-200 rounded-lg space-y-2">
            <Text size="2" weight="bold" className="text-neutral-800 block">
              Form Source
            </Text>
            <Flex align="center" gap="2">
              <FileText size={18} className="text-emerald-600 shrink-0" />
              <Box>
                <Text size="2" weight="medium" className="text-neutral-900 block">
                  {currentTicket.formTemplateTitle || "Customer Intake Form"}
                </Text>
                <Text size="1" className="text-neutral-500">
                  Submitted via Web Chat Session
                </Text>
              </Box>
            </Flex>
          </Box>
        </div>

        {/* HOME Work Order Escalation Details */}
        {workOrder && (
          <Box className="p-3.5 bg-purple-50/60 border border-purple-200/90 rounded-lg space-y-3">
            <Flex justify="between" align="center" wrap="wrap" gap="2">
              <Flex align="center" gap="2">
                <Building2 size={18} className="text-purple-700" />
                <Box>
                  <Flex align="center" gap="2">
                    <Text size="2" weight="bold" className="text-purple-950 font-mono">
                      {workOrder.homeWoId ? `HOME WO #${workOrder.homeWoId}` : "Eskalasi HOME"}
                    </Text>
                    <Badge
                      size="1"
                      variant="solid"
                      color={
                        workOrder.status === "RESOLVED"
                          ? "green"
                          : workOrder.status === "FAILED" || workOrder.status === "REJECTED"
                          ? "red"
                          : workOrder.status === "IN_PROGRESS"
                          ? "amber"
                          : "purple"
                      }
                    >
                      {workOrder.status === "RESOLVED"
                        ? "Selesai (Resolved)"
                        : workOrder.status === "FAILED"
                        ? "Gagal Kirim"
                        : workOrder.status === "REJECTED"
                        ? "Ditolak HOME"
                        : workOrder.status === "IN_PROGRESS"
                        ? "Investigasi Berjalan"
                        : workOrder.status === "PENDING"
                        ? "Sedang Dikirim"
                        : "Terkirim ke HOME"}
                    </Badge>
                    {isSimulatedWorkOrder(workOrder.homeWoId) && (
                      <Badge size="1" variant="soft" color="gray">
                        Simulasi (tidak terkirim ke HOME)
                      </Badge>
                    )}
                  </Flex>
                  <Text size="1" className="text-purple-800/80">
                    Departemen Tujuan: <strong>{workOrder.department}</strong>
                  </Text>
                </Box>
              </Flex>

              {workOrder.status === "FAILED" && caps.canEscalate && (
                <Button
                  size="1"
                  color="purple"
                  variant="surface"
                  className="cursor-pointer text-xs"
                  onClick={() => setIsEscalateModalOpen(true)}
                >
                  Coba Lagi Eskalasi (Retry)
                </Button>
              )}
            </Flex>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <Box className="p-2 bg-white/80 border border-purple-100 rounded-md">
                <Text size="1" className="text-purple-700 font-semibold block uppercase tracking-wider text-[10px]">
                  Assigned HOME PIC
                </Text>
                <Text size="2" weight="medium" className="text-neutral-900">
                  {workOrder.picName}
                </Text>
                {workOrder.picEmail && (
                  <Text size="1" className="text-neutral-500 text-[11px]">
                    {workOrder.picEmail}
                  </Text>
                )}
              </Box>

              <Box className="p-2 bg-white/80 border border-purple-100 rounded-md">
                <Text size="1" className="text-purple-700 font-semibold block uppercase tracking-wider text-[10px]">
                  Originating CRM Agent
                </Text>
                <Text size="2" weight="medium" className="text-neutral-900">
                  {workOrder.escalatedByName}
                </Text>
                <Text size="1" className="text-neutral-500 text-[11px]">
                  {new Date(workOrder.escalatedAt).toLocaleString("id-ID", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </Text>
              </Box>
            </div>

            {workOrder.notes && (
              <Box className="p-2 bg-white/70 border border-purple-100 rounded-md text-xs">
                <Text size="1" className="text-purple-700 font-semibold block uppercase tracking-wider text-[10px] mb-0.5">
                  Catatan Eskalasi Agen
                </Text>
                <Text size="2" className="text-neutral-800 whitespace-pre-wrap">
                  {workOrder.notes}
                </Text>
              </Box>
            )}

            {workOrder.resolutionNotes && (
              <Box className="p-2 bg-emerald-50 border border-emerald-200 rounded-md text-xs">
                <Flex align="center" gap="2" className="mb-0.5">
                  <CheckCircle2 size={13} className="text-emerald-700" />
                  <Text size="1" className="text-emerald-800 font-semibold uppercase tracking-wider text-[10px]">
                    Hasil Investigasi / Resolusi HOME
                  </Text>
                </Flex>
                <Text size="2" className="text-emerald-950 font-medium whitespace-pre-wrap">
                  {workOrder.resolutionNotes}
                </Text>
              </Box>
            )}

            {workOrder.lastError && (
              <Callout.Root color="red" size="1">
                <Callout.Icon>
                  <AlertCircle size={13} />
                </Callout.Icon>
                <Callout.Text>
                  Gagal transmisi: {workOrder.lastError}
                </Callout.Text>
              </Callout.Root>
            )}
          </Box>
        )}

        {/* Submitted Form Responses Breakdown */}
        <Box className="p-3.5 bg-neutral-50/70 border border-neutral-200 rounded-lg space-y-2.5">
          <Text size="2" weight="bold" className="text-neutral-900 block">
            Submitted Form Responses
          </Text>

          {Object.keys(currentTicket.formData || {}).length === 0 ? (
            <Text size="2" className="text-neutral-400 italic">
              No form data answers recorded.
            </Text>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {buildFormAnswerRows(currentTicket.formData, currentTicket.formFields).map(({ key, label, value: val }) => (
                <Box
                  key={key}
                  className="p-2.5 bg-white border border-neutral-200/80 rounded-md"
                >
                  <label className="text-[11px] font-semibold text-neutral-500 block mb-0.5">
                    {label}
                  </label>
                  <Text size="2" className="text-neutral-900 font-medium break-words">
                    {typeof val === "object"
                      ? JSON.stringify(val)
                      : String(val || "-")}
                  </Text>
                </Box>
              ))}
            </div>
          )}
        </Box>

        {/* Uploaded Attachments & Evidence */}
        {currentTicket.attachments && currentTicket.attachments.length > 0 && (
          <Box className="space-y-2">
            <Flex align="center" gap="2">
              <Paperclip size={16} className="text-neutral-600" />
              <Text size="2" weight="bold" className="text-neutral-900">
                Uploaded Evidence & Attachments ({currentTicket.attachments.length})
              </Text>
            </Flex>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {currentTicket.attachments.map((att) => (
                <a
                  key={att.id}
                  href={att.downloadUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2.5 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-lg transition-colors group"
                >
                  <Flex align="center" gap="2" className="overflow-hidden">
                    <FileText size={18} className="text-emerald-600 shrink-0" />
                    <Box className="overflow-hidden">
                      <Text
                        size="2"
                        weight="medium"
                        className="text-neutral-800 truncate block group-hover:text-emerald-700"
                      >
                        {att.fileName}
                      </Text>
                      <Text size="1" className="text-neutral-400 text-[11px]">
                        {(att.fileSize / 1024).toFixed(1)} KB &bull; {att.mimeType}
                      </Text>
                    </Box>
                  </Flex>
                  <ExternalLink size={14} className="text-neutral-400 group-hover:text-emerald-600 shrink-0 ml-2" />
                </a>
              ))}
            </div>
          </Box>
        )}

        <Separator size="4" />

        {/* Audit Trail & Internal Activity Log */}
        <Box className="space-y-3">
          <Flex align="center" gap="2">
            <Clock size={16} className="text-neutral-600" />
            <Text size="2" weight="bold" className="text-neutral-900">
              Activity & Internal Notes
            </Text>
          </Flex>

          {/* Activity Timeline List */}
          <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
            {(currentTicket.activities || []).map((act) => (
              <Box
                key={act.id}
                className="p-2.5 bg-neutral-50/90 border border-neutral-200/80 rounded-md text-xs space-y-1"
              >
                <Flex justify="between" align="center">
                  <Flex align="center" gap="2">
                    <span className="font-semibold text-neutral-800">
                      {act.actorName}
                    </span>
                    <Badge size="1" color={act.actorType === "CUSTOMER" ? "green" : act.actorType === "AGENT" ? "blue" : "gray"} variant="surface">
                      {act.actorType}
                    </Badge>
                  </Flex>
                  <span className="text-[11px] text-neutral-400 tabular-nums">
                    {new Date(act.createdAt).toLocaleString("id-ID", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </span>
                </Flex>

                {act.action === "STATUS_CHANGE" && (
                  <Flex align="center" gap="2" className="text-neutral-600">
                    <ArrowRight size={12} className="text-neutral-400" />
                    <span>Changed status to <strong>{act.toStatus}</strong></span>
                  </Flex>
                )}

                {act.notes && (
                  <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed mt-1">
                    {act.notes}
                  </p>
                )}
              </Box>
            ))}
          </div>

          {/* Add Note Input Form */}
          <form onSubmit={handleAddNote} className="space-y-2 pt-1">
            <TextArea
              placeholder="Add an internal note or investigation update..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={2}
              size="2"
            />
            <Flex justify="end">
              <Button
                type="submit"
                size="1"
                color="jade"
                disabled={!noteText.trim() || isSubmittingNote}
                className="cursor-pointer"
              >
                {isSubmittingNote ? (
                  <Loader2 size={13} className="animate-spin mr-1" />
                ) : (
                  <Send size={13} className="mr-1" />
                )}
                Add Note
              </Button>
            </Flex>
          </form>
        </Box>
      </Box>

      {/* Confirm Status Change Modal */}
      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onOpenChange={(open) => !open && setPendingStatus(null)}
        title={pendingIsReopen ? "Reopen Ticket" : "Confirm Status Change"}
        description={
          pendingIsReopen
            ? `Reopen ticket "${currentTicket.ticketNumber}" and move it back to In Progress? A reason is required for the audit trail.`
            : `Are you sure you want to change the status of ticket "${currentTicket.ticketNumber}" to ${
                pendingStatus ? STATUS_CONFIG[pendingStatus].label : ""
              }?`
        }
        confirmLabel={pendingIsReopen ? "Reopen" : "Update Status"}
        confirmDisabled={pendingIsReopen && !reopenNote.trim()}
        cancelLabel="Cancel"
        color={
          pendingStatus === "RESOLVED"
            ? "jade"
            : pendingStatus === "ESCALATED"
            ? "purple"
            : pendingStatus === "IN_PROGRESS"
            ? "amber"
            : pendingStatus === "CLOSED"
            ? "gray"
            : "blue"
        }
        busy={isUpdatingStatus}
        onConfirm={async () => {
          if (pendingStatus) {
            const next = pendingStatus;
            const note = pendingIsReopen ? reopenNote.trim() : undefined;
            setPendingStatus(null);
            await handleStatusChange(next, note);
          }
        }}
      >
        {pendingIsReopen && (
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="reopen-reason" size="2" weight="medium">
              Reason for reopening
            </Text>
            <TextArea
              id="reopen-reason"
              value={reopenNote}
              onChange={(e) => setReopenNote(e.target.value)}
              placeholder="e.g. Customer reported the issue happened again"
              maxLength={1000}
              rows={3}
            />
          </Flex>
        )}
      </ConfirmDialog>

      {/* Confirm Priority Change Modal */}
      <ConfirmDialog
        open={Boolean(pendingPriority)}
        onOpenChange={(open) => !open && setPendingPriority(null)}
        title="Confirm Priority Change"
        description={`Are you sure you want to change the priority of ticket "${currentTicket.ticketNumber}" to ${pendingPriority}?`}
        confirmLabel="Update Priority"
        cancelLabel="Cancel"
        color={
          pendingPriority === "URGENT"
            ? "red"
            : pendingPriority === "HIGH"
            ? "amber"
            : "blue"
        }
        onConfirm={async () => {
          if (pendingPriority) {
            const next = pendingPriority;
            setPendingPriority(null);
            await handlePriorityChange(next);
          }
        }}
      />
      {/* Escalate to HOME Modal (only when the integration is enabled) */}
      {currentTicket && caps.canEscalate && (
        <EscalateToHomeModal
          open={isEscalateModalOpen}
          onOpenChange={setIsEscalateModalOpen}
          ticket={currentTicket}
          onSuccess={(newWo) => {
            setWorkOrder(newWo);
            const updated = {
              ...currentTicket,
              status: "ESCALATED" as TicketStatusType,
            };
            setCurrentTicket(updated);
            onTicketUpdated?.(updated);
          }}
        />
      )}
    </AppDialog>
  );
}

