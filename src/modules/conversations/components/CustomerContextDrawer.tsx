"use client";

import { useState, useEffect } from "react";
import {
  Box,
  Flex,
  Text,
  Badge,
  Button,
  IconButton,
  ScrollArea,
  Avatar,
  Separator,
  Tabs,
} from "@radix-ui/themes";
import {
  X,
  User,
  Phone,
  Globe,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ExternalLink,
  ArrowRightLeft,
  Copy,
  Check,
  FileText,
  Layers,
  UserCheck,
  Ticket as TicketIcon,
  Loader2,
  Send,
  AlertCircle,
  FolderPlus,
} from "lucide-react";
import { Callout } from "@radix-ui/themes";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { ConversationGroupModal } from "./ConversationGroupModal";
import { getGroupColorStyle } from "../utils/group-colors";
import { sendFollowUpAction } from "../actions";
import type {
  ConversationGroupDTO,
  ConversationGroupStateDTO,
  ConversationSessionDTO,
  SessionStatusType,
} from "../types";
import { getCustomerDisplayName, formatPhoneNumber, getCustomerInitials, isWebVisitorId } from "../utils/format";
import { getTicketsByCustomerIdAction } from "@/modules/tickets/actions";
import type { TicketDTO } from "@/modules/tickets/types";
import { TicketDetailModal } from "@/modules/tickets/components/TicketDetailModal";
import { realtimeClient } from "@/realtime/client";

interface CustomerContextDrawerProps {
  session: ConversationSessionDTO | null;
  onClose: () => void;
  onTransferClick: () => void;
  onResolveClick: () => void;
  groups?: ConversationGroupDTO[];
  currentGroupId?: string | null;
  onGroupsUpdated?: (state: ConversationGroupStateDTO) => void;
}

function getStatusBadgeColor(
  status: SessionStatusType
): "amber" | "jade" | "gray" | "blue" {
  switch (status) {
    case "QUEUED":
      return "amber";
    case "ACTIVE":
      return "jade";
    case "BOT":
      return "blue";
    default:
      return "gray";
  }
}

export function CustomerContextDrawer({
  session,
  onClose,
  onTransferClick,
  onResolveClick,
  groups = [],
  currentGroupId = null,
  onGroupsUpdated,
}: CustomerContextDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "tickets">("summary");
  const [tickets, setTickets] = useState<TicketDTO[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<TicketDTO | null>(null);
  const [isTicketModalOpen, setIsTicketModalOpen] = useState(false);
  const [confirmFollowUpOpen, setConfirmFollowUpOpen] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [isSendingFollowUp, setIsSendingFollowUp] = useState(false);
  const [followUpFeedback, setFollowUpFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const customerId = session?.customer?.id;
  const sessionId = session?.id;

  useEffect(() => {
    setFollowUpFeedback(null);
    setConfirmFollowUpOpen(false);
  }, [sessionId]);

  useEffect(() => {
    if (!customerId) return;
    let ignore = false;
    const timer = setTimeout(() => {
      setIsLoadingTickets(true);
      getTicketsByCustomerIdAction(customerId)
        .then((res) => {
          if (!ignore && res.success && res.data) {
            setTickets(res.data);
          }
        })
        .finally(() => {
          if (!ignore) setIsLoadingTickets(false);
        });
    }, 0);

    const unsubscribe = realtimeClient.subscribe<TicketDTO>(
      `customer:${customerId}:tickets`,
      (event) => {
        if (event.type === "ticket.created") {
          const newTicket = event.payload;
          setTickets((prev) => {
            if (prev.some((t) => t.id === newTicket.id)) return prev;
            return [newTicket, ...prev];
          });
        } else if (event.type === "ticket.updated") {
          const updated = event.payload;
          setTickets((prev) =>
            prev.map((t) => (t.id === updated.id ? updated : t))
          );
        }
      }
    );

    const currentGroup = currentGroupId
    ? groups.find((g) => g.id === currentGroupId) || null
    : null;
  const currentGroupStyle = currentGroup
    ? getGroupColorStyle(currentGroup.color)
    : null;

  return () => {
      ignore = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [customerId]);

  if (!session) return null;

  const { customer } = session;
  const displayName = getCustomerDisplayName(customer);
  const rawPhone = customer.phoneNumber || customer.accountUniqId;
  const formattedPhone = formatPhoneNumber(rawPhone);
  const isWebInbound = customer.channelIntegrationId === "WEB_INBOUND" || isWebVisitorId(rawPhone);
  const isResolvedOrClosed =
    session.status === "RESOLVED" || session.status === "CLOSED";
  const hasWhatsAppChannel =
    Boolean(customer.channelIntegrationId) &&
    !isWebInbound &&
    Boolean(rawPhone?.trim());

  const handleConfirmFollowUp = async () => {
    setIsSendingFollowUp(true);
    setFollowUpFeedback(null);
    try {
      const res = await sendFollowUpAction(session.id);
      setFollowUpFeedback({
        type: res.success ? "success" : "error",
        text: res.message || (res.success ? "Follow-up WhatsApp message sent." : "Failed to send follow-up message."),
      });
    } catch {
      setFollowUpFeedback({
        type: "error",
        text: "Unexpected error while sending follow-up message.",
      });
    } finally {
      setIsSendingFollowUp(false);
      setConfirmFollowUpOpen(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      const currentGroup = currentGroupId
    ? groups.find((g) => g.id === currentGroupId) || null
    : null;
  const currentGroupStyle = currentGroup
    ? getGroupColorStyle(currentGroup.color)
    : null;

  return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const currentGroup = currentGroupId
    ? groups.find((g) => g.id === currentGroupId) || null
    : null;
  const currentGroupStyle = currentGroup
    ? getGroupColorStyle(currentGroup.color)
    : null;

  return (
    <Flex
      direction="column"
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "var(--color-surface)",
        borderLeft: "1px solid var(--gray-a4)",
      }}
    >
      {/* Top Header */}
      <Box
        px="4"
        py="3"
        style={{
          borderBottom: "1px solid var(--gray-a4)",
        }}
      >
        <Flex justify="between" align="center">
          <Flex align="center" gap="2">
            <User size={16} style={{ color: "var(--jade-11)" }} />
            <Text size="3" weight="bold">
              Customer Context
            </Text>
          </Flex>
          <IconButton
            variant="ghost"
            color="gray"
            size="2"
            onClick={onClose}
            aria-label="Close customer panel"
          >
            <X size={16} />
          </IconButton>
        </Flex>
      </Box>

      {/* Tabs */}
      <Tabs.Root
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as "summary" | "tickets")}
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <Box px="4" pt="2" style={{ borderBottom: "1px solid var(--gray-a3)", flexShrink: 0 }}>
          <Tabs.List size="1">
            <Tabs.Trigger value="summary">
              <Flex align="center" gap="1">
                <Layers size={13} />
                <span>Summary</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="tickets">
              <Flex align="center" gap="1">
                <FileText size={13} />
                <span>Tickets & Forms</span>
              </Flex>
            </Tabs.Trigger>
          </Tabs.List>
        </Box>

        <ScrollArea type="auto" scrollbars="vertical" style={{ flex: 1, minHeight: 0 }}>
          <Tabs.Content value="summary">
            <Box p="4">
              <Flex direction="column" gap="4">
                {/* Customer Profile Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Flex align="center" gap="3" mb="3">
                    <Avatar
                      fallback={getCustomerInitials(displayName, rawPhone)}
                      style={{ flexShrink: 0 }}
                      size="3"
                      radius="full"
                      color="jade"
                      variant="soft"
                    />
                    <Flex direction="column" style={{ minWidth: 0, flex: 1 }}>
                      <Text size="2" weight="bold" truncate>
                        {displayName}
                      </Text>
                      <Flex align="center" gap="1">
                        {isWebInbound ? (
                          <Globe size={11} style={{ color: "var(--gray-9)", flexShrink: 0 }} />
                        ) : (
                          <Phone size={11} style={{ color: "var(--gray-9)", flexShrink: 0 }} />
                        )}
                        <Text
                          size="1"
                          color="gray"
                          truncate
                          title={rawPhone}
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            maxWidth: "135px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formattedPhone}
                        </Text>
                      </Flex>
                    </Flex>
                  </Flex>

                  <Separator size="4" mb="3" />

                  <Flex direction="column" gap="2">
                    {/* Phone / WA ID */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        {isWebInbound ? "Visitor ID" : "WhatsApp No."}
                      </Text>
                      <Flex align="center" gap="1">
                        <Text
                          size="1"
                          weight="medium"
                          truncate
                          title={rawPhone}
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            maxWidth: "135px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {rawPhone}
                        </Text>
                        <IconButton
                          size="1"
                          variant="ghost"
                          color="gray"
                          onClick={() => handleCopy(rawPhone, "phone")}
                          title="Copy phone number"
                        >
                          {copiedKey === "phone" ? (
                            <Check size={12} style={{ color: "var(--jade-11)" }} />
                          ) : (
                            <Copy size={12} />
                          )}
                        </IconButton>
                      </Flex>
                    </Flex>

                    {/* Qontak Room ID if available */}
                    {session.qontakRoomId && (
                      <Flex justify="between" align="center">
                        <Text size="1" color="gray">
                          Qontak Room
                        </Text>
                        <Flex align="center" gap="1">
                          <Text
                            size="1"
                            color="gray"
                            style={{
                              fontFamily: "monospace",
                              fontSize: "11px",
                              maxWidth: "110px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {session.qontakRoomId}
                          </Text>
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="gray"
                            onClick={() => handleCopy(session.qontakRoomId!, "qontak")}
                            title="Copy Qontak Room ID"
                          >
                            {copiedKey === "qontak" ? (
                              <Check size={12} style={{ color: "var(--jade-11)" }} />
                            ) : (
                              <Copy size={12} />
                            )}
                          </IconButton>
                        </Flex>
                      </Flex>
                    )}

                    {/* Consent status */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Terms & Privacy
                      </Text>
                      {customer.hasAcceptedConsent ? (
                        <Badge size="1" color="jade" variant="soft">
                          <Flex align="center" gap="1">
                            <ShieldCheck size={11} />
                            <span>Accepted</span>
                          </Flex>
                        </Badge>
                      ) : (
                        <Badge size="1" color="amber" variant="soft">
                          Pending
                        </Badge>
                      )}
                    </Flex>

                    {/* Registered Date */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        First Contact
                      </Text>
                      <Flex align="center" gap="1">
                        <Calendar size={11} style={{ color: "var(--gray-9)" }} />
                        <Text size="1" color="gray">
                          {new Date(customer.createdAt).toLocaleDateString("en-US", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </Text>
                      </Flex>
                    </Flex>
                  </Flex>
                </Box>

                {/* Session Details Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Text size="2" weight="bold" mb="3">
                    Session Details
                  </Text>

                  <Flex direction="column" gap="2">
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Current Status
                      </Text>
                      <Badge
                        size="1"
                        variant="soft"
                        color={getStatusBadgeColor(session.status)}
                      >
                        {session.status}
                      </Badge>
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Service Category
                      </Text>
                      <Badge size="1" variant="surface" color="gray">
                        {session.serviceCategory || "Unassigned"}
                      </Badge>
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Assigned Agent
                      </Text>
                      {session.assignedAgent ? (
                        <Flex align="center" gap="1">
                          <UserCheck size={12} style={{ color: "var(--jade-11)" }} />
                          <Text size="1" weight="medium">
                            {session.assignedAgent.displayName || session.assignedAgent.name}
                          </Text>
                        </Flex>
                      ) : (
                        <Text size="1" color="amber">
                          Unassigned
                        </Text>
                      )}
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Session Started
                      </Text>
                      <Flex align="center" gap="1">
                        <Clock size={11} style={{ color: "var(--gray-9)" }} />
                        <Text size="1" color="gray">
                          {new Date(session.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Text>
                      </Flex>
                    </Flex>

                    {session.resolvedAt && (
                      <Flex justify="between" align="center">
                        <Text size="1" color="gray">
                          Resolved At
                        </Text>
                        <Text size="1" color="jade">
                          {new Date(session.resolvedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Text>
                      </Flex>
                    )}
                  </Flex>

                  {/* Customer Web Chat Link */}
                  {session.sessionToken && (
                    <Box mt="3" pt="2" style={{ borderTop: "1px solid var(--gray-a3)" }}>
                      <Button
                        size="1"
                        variant="outline"
                        color="gray"
                        style={{ width: "100%", cursor: "pointer" }}
                        onClick={() =>
                          window.open(
                            session.customerChatUrl || `/c/${session.sessionToken}`,
                            "_blank",
                            "noopener,noreferrer"
                          )
                        }
                      >
                        <ExternalLink size={12} />
                        <span>Open Customer View</span>
                      </Button>
                    </Box>
                  )}
                </Box>

                {/* Quick Actions Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Text as="div" size="2" weight="bold" mb="3">
                    Conversation Actions
                  </Text>

                  <Flex direction="column" gap="2">
                    <Button
                      size="2"
                      variant="soft"
                      color="gray"
                      onClick={() => setGroupModalOpen(true)}
                      style={{ cursor: "pointer" }}
                    >
                      {currentGroupStyle ? (
                        <span
                          style={{
                            width: "9px",
                            height: "9px",
                            borderRadius: "9999px",
                            backgroundColor: currentGroupStyle.swatch,
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <FolderPlus size={14} />
                      )}
                      <span>
                        {currentGroup ? `Group: ${currentGroup.name}` : "Add to Group"}
                      </span>
                    </Button>

                    {hasWhatsAppChannel && (
                      <Button
                        size="2"
                        variant="soft"
                        color="amber"
                        disabled={isSendingFollowUp}
                        onClick={() => {
                          setFollowUpFeedback(null);
                          setConfirmFollowUpOpen(true);
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        <Send size={14} />
                        <span>Follow Up</span>
                      </Button>
                    )}

                    {!isResolvedOrClosed && (
                      <>
                        <Button
                          size="2"
                          variant="soft"
                          color="blue"
                          onClick={onTransferClick}
                          style={{ cursor: "pointer" }}
                        >
                          <ArrowRightLeft size={14} />
                          <span>Transfer Conversation</span>
                        </Button>

                        <Button
                          size="2"
                          variant="soft"
                          color="jade"
                          onClick={onResolveClick}
                          style={{ cursor: "pointer" }}
                        >
                          <CheckCircle2 size={14} />
                          <span>Resolve Conversation</span>
                        </Button>
                      </>
                    )}

                    {isResolvedOrClosed && (
                      <Flex align="center" gap="2" p="2" style={{ backgroundColor: "var(--gray-3)", borderRadius: "6px" }}>
                        <CheckCircle2 size={16} style={{ color: "var(--jade-11)" }} />
                        <Text size="1" color="gray">
                          This conversation was resolved on {session.resolvedAt ? new Date(session.resolvedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "today"}.
                        </Text>
                      </Flex>
                    )}

                    {followUpFeedback && (
                      <Callout.Root
                        color={followUpFeedback.type === "success" ? "jade" : "red"}
                        size="1"
                      >
                        <Callout.Icon>
                          {followUpFeedback.type === "success" ? (
                            <CheckCircle2 size={14} />
                          ) : (
                            <AlertCircle size={14} />
                          )}
                        </Callout.Icon>
                        <Callout.Text size="1">{followUpFeedback.text}</Callout.Text>
                      </Callout.Root>
                    )}
                  </Flex>
                </Box>
              </Flex>
            </Box>
          </Tabs.Content>

          <Tabs.Content value="tickets">
            <Box p="4" className="space-y-3">
              {isLoadingTickets && tickets.length === 0 ? (
                <Flex align="center" justify="center" py="8" gap="2">
                  <Loader2 size={18} className="animate-spin text-emerald-600" />
                  <Text size="1" color="gray">
                    Loading customer tickets...
                  </Text>
                </Flex>
              ) : tickets.length === 0 ? (
                <Flex
                  direction="column"
                  align="center"
                  justify="center"
                  py="6"
                  gap="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px dashed var(--gray-a4)",
                    textAlign: "center",
                  }}
                >
                  <Box
                    p="3"
                    style={{
                      borderRadius: "9999px",
                      backgroundColor: "var(--jade-a2)",
                    }}
                  >
                    <TicketIcon size={24} style={{ color: "var(--jade-11)" }} />
                  </Box>
                  <Text size="2" weight="medium">
                    No Tickets Filed
                  </Text>
                  <Text size="1" color="gray" style={{ maxWidth: "240px", lineHeight: "1.4" }}>
                    Forms submitted by this customer will appear here with full status and evidence.
                  </Text>
                </Flex>
              ) : (
                <div className="space-y-2.5">
                  <Flex justify="between" align="center" className="text-xs text-neutral-500 mb-1">
                    <span>Tickets ({tickets.length})</span>
                    <Badge size="1" color="green" variant="soft">Live</Badge>
                  </Flex>
                  {tickets.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => {
                        setSelectedTicket(t);
                        setIsTicketModalOpen(true);
                      }}
                      className="p-3 bg-neutral-50 hover:bg-neutral-100/90 border border-neutral-200/90 rounded-xl transition-all cursor-pointer shadow-2xs space-y-1.5"
                    >
                      <Flex justify="between" align="center">
                        <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/60">
                          {t.ticketNumber}
                        </span>
                        <Badge
                          size="1"
                          color={
                            t.status === "NEW"
                              ? "blue"
                              : t.status === "IN_PROGRESS"
                              ? "amber"
                              : t.status === "ESCALATED"
                              ? "purple"
                              : t.status === "RESOLVED"
                              ? "green"
                              : "gray"
                          }
                          variant="soft"
                        >
                          {t.status.replace("_", " ")}
                        </Badge>
                      </Flex>

                      <p className="font-semibold text-xs text-neutral-900 line-clamp-1">
                        {t.title}
                      </p>

                      <Flex justify="between" align="center" className="text-[11px] text-neutral-400">
                        <span>{t.category}</span>
                        <span>
                          {new Date(t.createdAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      </Flex>
                    </div>
                  ))}
                </div>
              )}
            </Box>
          </Tabs.Content>
        </ScrollArea>
      </Tabs.Root>

      {/* Ticket Detail Modal */}
      <TicketDetailModal
        open={isTicketModalOpen}
        onOpenChange={setIsTicketModalOpen}
        ticket={selectedTicket}
        onTicketUpdated={(updated) => {
          setSelectedTicket(updated);
          setTickets((prev) =>
            prev.map((t) => (t.id === updated.id ? updated : t))
          );
        }}
      />

      {/* Follow Up Confirmation */}
      <ConfirmDialog
        open={confirmFollowUpOpen}
        onOpenChange={setConfirmFollowUpOpen}
        title="Send Follow-Up WhatsApp"
        description={`Resend the web-chat link to ${displayName} (${formattedPhone}) using the approved follow-up WhatsApp template?`}
        confirmLabel="Send Follow Up"
        cancelLabel="Cancel"
        color="amber"
        busy={isSendingFollowUp}
        onConfirm={handleConfirmFollowUp}
      />

      {/* Add to Group Modal */}
      {onGroupsUpdated && (
        <ConversationGroupModal
          open={groupModalOpen}
          onOpenChange={setGroupModalOpen}
          sessionId={session.id}
          customerLabel={displayName}
          groups={groups}
          currentGroupId={currentGroupId}
          onUpdated={onGroupsUpdated}
        />
      )}
    </Flex>
  );
}

