"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Badge,
  Callout,
  IconButton,
  Avatar,
} from "@radix-ui/themes";
import {
  MessageSquare,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Phone,
  UserCheck,
  PanelRight,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { TransferChatModal } from "./TransferChatModal";
import { CustomerContextDrawer } from "./CustomerContextDrawer";
import { realtimeClient } from "@/realtime/client";
import {
  getConversationDetailAction,
  sendAgentMessageAction,
  markConversationReadAction,
  resolveConversationAction,
} from "../actions";
import { ChatMessageItem, type SubmittedTicketRef } from "./ChatMessageItem";
import { ChatComposer } from "./ChatComposer";
import { getTicketByIdAction, getTicketsByCustomerIdAction } from "@/modules/tickets/actions";
import { TicketDetailModal } from "@/modules/tickets/components/TicketDetailModal";
import type { TicketDTO } from "@/modules/tickets/types";
import type {
  ConversationGroupDTO,
  ConversationGroupStateDTO,
  ConversationSessionDTO,
  MessageDTO,
  SessionStatusType,
} from "../types";
import { getCustomerDisplayName, formatPhoneNumber, getCustomerInitials, isSameDay, formatDateDivider } from "../utils/format";

interface ChatStreamPaneProps {
  selectedSession: ConversationSessionDTO | null;
  onSessionUpdated: (updated: ConversationSessionDTO) => void;
  onBackMobile?: () => void;
  groups?: ConversationGroupDTO[];
  groupAssignments?: Record<string, string>;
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

function getInitials(name?: string | null, phone?: string | null): string {
  return getCustomerInitials(name, phone);
}
function _unusedInitials(name?: string, phone?: string) {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.trim().slice(0, 2).toUpperCase();
  }
  if (phone && phone.trim().length >= 2) {
    return phone.trim().slice(-2);
  }
  return "WA";
}

export function ChatStreamPane({
  selectedSession,
  onSessionUpdated,
  onBackMobile,
  groups = [],
  groupAssignments = {},
  onGroupsUpdated,
}: ChatStreamPaneProps) {
  const [sessionDetail, setSessionDetail] = useState<ConversationSessionDTO | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resolve confirmation dialog state
  const [resolveConfirmOpen, setResolveConfirmOpen] = useState(false);
  const [isResolving, setIsResolving] = useState(false);

  // In-stream ticket detail modal state
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<TicketDTO | null>(null);
  const [openingTicketId, setOpeningTicketId] = useState<string | null>(null);
  const [customerTickets, setCustomerTickets] = useState<TicketDTO[]>([]);

  // Column 3 Drawer & Transfer Modal state (Desktop vs Mobile separation)
  const [isDesktopInfoOpen, setIsDesktopInfoOpen] = useState(true);
  const [isMobileInfoOpen, setIsMobileInfoOpen] = useState(false);
  const [isLgScreen, setIsLgScreen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const checkLg = () => setIsLgScreen(window.innerWidth >= 1024);
    checkLg();
    window.addEventListener("resize", checkLg);
  return () => window.removeEventListener("resize", checkLg);
  }, []);

  const sessionId = selectedSession?.id ?? null;

  // Ensure mobile info drawer is closed whenever a new session is selected
  useEffect(() => {
    setIsMobileInfoOpen(false);
  }, [sessionId]);

  const handleTransferSuccess = (updated: ConversationSessionDTO) => {
    setSessionDetail(updated);
    if (updated.messages && updated.messages.length > 0) {
      setMessages(updated.messages);
    }
    onSessionUpdated(updated);
    setTimeout(() => scrollToBottom(true), 40);
  };

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    } else {
      messagesEndRef.current?.scrollIntoView({
        behavior: smooth ? "smooth" : "instant",
      });
    }
  }, []);

  // Fetch full conversation detail when selectedSession changes
  useEffect(() => {
    if (!sessionId) return;

    let ignore = false;
    async function loadDetail(targetId: string) {
      setIsLoading(true);
      setError(null);
      try {
        const res = await getConversationDetailAction(targetId);
        if (ignore) return;
        if (res.success && res.data) {
          setSessionDetail(res.data);
          setMessages(res.data.messages || []);
          if (res.data.unreadCount > 0) {
            void markConversationReadAction(targetId);
          }
          setTimeout(() => scrollToBottom(false), 40);
        } else {
          setError(res.message || "Failed to load conversation messages.");
        }
      } catch {
        if (!ignore) {
          setError("Network error while loading conversation.");
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    void loadDetail(sessionId);
  return () => {
      ignore = true;
    };
  }, [sessionId, scrollToBottom]);

  // Subscribe to real-time message events for the active session
  useEffect(() => {
    if (!sessionId) return;

    const scope = `session:${sessionId}`;
    const unsubscribe = realtimeClient.subscribe<MessageDTO>(scope, (event) => {
      if (event.type === "conversation.message.created" && event.payload) {
        const incoming = event.payload;
        setMessages((prev) => {
          const existingIndex = prev.findIndex(
            (m) =>
              m.id === incoming.id ||
              (incoming.tempId && m.tempId === incoming.tempId)
          );
          if (existingIndex !== -1) {
            const copy = [...prev];
            copy[existingIndex] = { ...incoming, pending: false };
            return copy;
          }
          return [...prev, incoming];
        });

        if (incoming.senderType === "CUSTOMER") {
          void markConversationReadAction(sessionId);
        }
        setTimeout(() => scrollToBottom(true), 40);
      }
    });

    // Gateway revoked our access (e.g. chat transferred to another agent)
    const unsubscribeRevoked = realtimeClient.onRevoked(scope, () => {
      setMessages([]);
      setSessionDetail(null);
      setError("Percakapan ini telah dialihkan. Anda tidak lagi memiliki akses ke percakapan ini.");
    });

  return () => {
      unsubscribe();
      unsubscribeRevoked();
    };
  }, [sessionId, scrollToBottom]);

  const handleSendMessage = async (payload: {
    content: string;
    mediaUrl?: string | null;
    attachments?: Array<{
      url: string;
      fileName: string;
      fileSize?: number;
      mimeType?: string;
      isImage?: boolean;
    }>;
    metadata?: Record<string, unknown> | null;
  }) => {
    const active = sessionDetail || selectedSession;
    if (!active) return;

    const mergedMetadata = {
      ...(payload.metadata || {}),
      ...(payload.attachments?.length ? { attachments: payload.attachments } : {}),
    };
    const finalMetadata = Object.keys(mergedMetadata).length > 0 ? mergedMetadata : null;

    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: MessageDTO = {
      id: tempId,
      tempId,
      sessionId: active.id,
      senderType: "AGENT",
      senderId: null,
      senderName: "You",
      content: payload.content,
      mediaUrl: payload.mediaUrl || payload.attachments?.[0]?.url || null,
      metadata: finalMetadata,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: true,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollToBottom(true), 30);

    const res = await sendAgentMessageAction({
      sessionId: active.id,
      content: payload.content,
      mediaUrl: payload.mediaUrl,
      metadata: finalMetadata,
      tempId,
    });

    if (res.success && res.data) {
      const saved = res.data;
      setMessages((prev) => {
        const alreadyReplaced = prev.some((m) => m.id === saved.id);
        if (alreadyReplaced) {
          return prev.filter((m) => m.id !== tempId);
        }
        return prev.map((m) =>
          m.tempId === tempId ? { ...saved, pending: false } : m
        );
      });

      const updatedSession: ConversationSessionDTO = {
        ...active,
        status:
          active.status === "QUEUED" || active.status === "BOT"
            ? "ACTIVE"
            : active.status,
        latestMessage: saved,
        updatedAt: saved.createdAt,
        unreadCount: 0,
      };
      setSessionDetail(updatedSession);
      onSessionUpdated(updatedSession);
    } else {
      setMessages((prev) => prev.filter((m) => m.tempId !== tempId));
      setError(res.message || "Failed to send message.");
    }
  };

  const handleConfirmResolve = async () => {
    const active = sessionDetail || selectedSession;
    if (!active || isResolving) return;

    setIsResolving(true);
    try {
      const res = await resolveConversationAction(active.id);
      if (res.success && res.data) {
        setSessionDetail(res.data);
        setMessages(res.data.messages || []);
        onSessionUpdated(res.data);
        setResolveConfirmOpen(false);
        setTimeout(() => scrollToBottom(true), 40);
      } else {
        setError(res.message || "Failed to resolve conversation.");
      }
    } finally {
      setIsResolving(false);
    }
  };

  const activeCustomerId = sessionDetail?.customer.id ?? selectedSession?.customer.id ?? null;

  useEffect(() => {
    if (!activeCustomerId) {
      setCustomerTickets([]);
      return;
    }

    let ignore = false;
    getTicketsByCustomerIdAction(activeCustomerId)
      .then((res) => {
        if (!ignore && res.success && res.data) {
          setCustomerTickets(res.data);
        }
      })
      .catch(() => {});

    const unsubTickets = realtimeClient.subscribe(
      `customer:${activeCustomerId}:tickets`,
      () => {
        getTicketsByCustomerIdAction(activeCustomerId)
          .then((res) => {
            if (!ignore && res.success && res.data) {
              setCustomerTickets(res.data);
            }
          })
          .catch(() => {});
      }
    );

    return () => {
      ignore = true;
      unsubTickets();
    };
  }, [activeCustomerId]);

  const handleOpenTicketById = useCallback(
    async (ticketId: string) => {
      if (!ticketId) return;
      const cached = customerTickets.find((t) => t.id === ticketId);
      if (cached) {
        setSelectedTicket(cached);
        setTicketModalOpen(true);
        return;
      }

      setOpeningTicketId(ticketId);
      try {
        const res = await getTicketByIdAction(ticketId);
        if (res.success && res.data) {
          setSelectedTicket(res.data);
          setTicketModalOpen(true);
        } else {
          setError(res.message || "Failed to load ticket details.");
        }
      } catch {
        setError("Failed to load ticket details.");
      } finally {
        setOpeningTicketId(null);
      }
    },
    [customerTickets]
  );

  if (!selectedSession) {
    return (
      <Flex
        direction="column"
        align="center"
        justify="center"
        p="6"
        gap="3"
        style={{
          flex: 1,
          height: "100%",
          backgroundColor: "var(--gray-1)",
          textAlign: "center",
        }}
      >
        <Box
          p="4"
          style={{
            borderRadius: "9999px",
            backgroundColor: "var(--jade-a2)",
            border: "1px solid var(--jade-a4)",
          }}
        >
          <MessageSquare size={28} style={{ color: "var(--jade-11)" }} />
        </Box>
        <Flex direction="column" gap="1" style={{ maxWidth: "360px" }}>
          <Text size="3" weight="medium">
            No Conversation Selected
          </Text>
          <Text size="2" color="gray">
            Choose a customer conversation from the left queue to view message history and send
            replies.
          </Text>
        </Flex>
      </Flex>
    );
  }

  const active = sessionDetail?.id === selectedSession.id ? sessionDetail : selectedSession;
  const customerDisplay = getCustomerDisplayName(active.customer);
  const formattedPhone = formatPhoneNumber(active.customer.phoneNumber || active.customer.accountUniqId);
  const isResolvedOrClosed =
    active.status === "RESOLVED" || active.status === "CLOSED";

  return (
    <Flex
      style={{
        flex: 1,
        height: "100%",
        minWidth: 0,
        width: "100%",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Column 2: Active Chat Stream */}
      <Flex
        direction="column"
        style={{
          flex: 1,
          height: "100%",
          minWidth: 0,
          backgroundColor: "#f8fafc",
        }}
      >
        {/* Top Chat Header */}
      <Box
        px={{ initial: "3", sm: "4" }}
        style={{
          backgroundColor: "var(--color-surface)",
          borderBottom: "1px solid var(--gray-a4)",
          minHeight: "56px",
          height: "56px",
          display: "flex",
          alignItems: "center",
          flexShrink: 0,
        }}
      >
        <Flex justify="between" align="center" gap="2" style={{ width: "100%", height: "100%" }}>
          <Flex align="center" gap="3" style={{ minWidth: 0, flex: 1 }}>
            {onBackMobile && (
              <Flex
                align="center"
                justify="center"
                display={{ initial: "flex", md: "none" }}
                style={{ flexShrink: 0 }}
              >
                <IconButton
                  variant="ghost"
                  size="2"
                  color="gray"
                  onClick={onBackMobile}
                  aria-label="Back to conversation list"
                  style={{
                    cursor: "pointer",
                    width: "32px",
                    height: "32px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginLeft: "-6px",
                    borderRadius: "8px",
                  }}
                >
                  <ArrowLeft size={18} />
                </IconButton>
              </Flex>
            )}

            <Avatar
              size="2"
              radius="full"
              fallback={getInitials(customerDisplay, active.customer.phoneNumber)}
              color="teal"
              variant="soft"
              highContrast
              style={{
                flexShrink: 0,
              }}
            />

            <Flex direction="column" justify="center" style={{ minWidth: 0, flex: 1, gap: "2px" }}>
              {/* Row 1: Name and Badges */}
              <Flex align="center" gap="2" style={{ minWidth: 0 }}>
                <Text
                  size="2"
                  weight="bold"
                  truncate
                  style={{
                    maxWidth: "220px",
                    lineHeight: "18px",
                    color: "var(--gray-12)",
                  }}
                >
                  {customerDisplay}
                </Text>
                <Badge
                  size="1"
                  variant="soft"
                  color={getStatusBadgeColor(active.status)}
                  style={{
                    flexShrink: 0,
                    fontSize: "10px",
                    fontWeight: 600,
                    height: "17px",
                    padding: "0 5px",
                    display: "inline-flex",
                    alignItems: "center",
                  }}
                >
                  {active.status}
                </Badge>
                {active.serviceCategory && (
                  <Badge
                    size="1"
                    variant="surface"
                    color="gray"
                    style={{
                      flexShrink: 0,
                      fontSize: "10px",
                      fontWeight: 500,
                      height: "17px",
                      padding: "0 5px",
                      display: "inline-flex",
                      alignItems: "center",
                    }}
                  >
                    {active.serviceCategory}
                  </Badge>
                )}
              </Flex>

              {/* Row 2: Phone & Agent on a single line */}
              <Flex align="center" gap="2" style={{ minWidth: 0, overflow: "hidden" }}>
                {customerDisplay !== formattedPhone && (
                  <Flex align="center" gap="1" style={{ flexShrink: 0 }}>
                    <Phone size={11} style={{ color: "var(--gray-9)", flexShrink: 0 }} />
                    <Text
                      size="1"
                      color="gray"
                      style={{
                        fontVariantNumeric: "tabular-nums",
                        fontSize: "11px",
                        lineHeight: "15px",
                        maxWidth: "160px",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formattedPhone}
                    </Text>
                  </Flex>
                )}
                {customerDisplay !== formattedPhone && active.assignedAgent && (
                  <Text size="1" color="gray" style={{ opacity: 0.5, flexShrink: 0, lineHeight: "15px" }}>
                    •
                  </Text>
                )}
                {active.assignedAgent && (
                  <Flex align="center" gap="1" style={{ minWidth: 0 }}>
                    <UserCheck size={11} style={{ color: "var(--jade-11)", flexShrink: 0 }} />
                    <Text size="1" color="gray" truncate style={{ fontSize: "11px", lineHeight: "15px" }}>
                      Assigned to{" "}
                      <span style={{ color: "var(--gray-12)", fontWeight: 500 }}>
                        {active.assignedAgent.displayName || active.assignedAgent.name}
                      </span>
                    </Text>
                  </Flex>
                )}
              </Flex>
            </Flex>
          </Flex>

          {/* Header Actions */}
          <Flex align="center" style={{ flexShrink: 0 }}>
            {/* Toggle Customer Context Panel (Column 3) */}
            <IconButton
              size="2"
              variant={(isLgScreen ? isDesktopInfoOpen : isMobileInfoOpen) ? "solid" : "soft"}
              color="gray"
              onClick={() => {
                if (isLgScreen) {
                  setIsDesktopInfoOpen(!isDesktopInfoOpen);
                } else {
                  setIsMobileInfoOpen(!isMobileInfoOpen);
                }
              }}
              title={(isLgScreen ? isDesktopInfoOpen : isMobileInfoOpen) ? "Close customer context" : "Open customer context"}
              aria-label={(isLgScreen ? isDesktopInfoOpen : isMobileInfoOpen) ? "Close customer context" : "Open customer context"}
              style={{
                cursor: "pointer",
                width: "32px",
                height: "32px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "8px",
              }}
            >
              <PanelRight size={16} />
            </IconButton>
          </Flex>
        </Flex>
      </Box>

      {/* Error Banner */}
      {error && (
        <Box px="4" pt="3">
          <Callout.Root color="red" size="1">
            <Callout.Icon>
              <AlertCircle size={15} />
            </Callout.Icon>
            <Callout.Text>{error}</Callout.Text>
          </Callout.Root>
        </Box>
      )}

      {/* Message Feed */}
      <div
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto p-4 flex flex-col gap-1 overscroll-y-contain [contain:layout]"
      >
        {isLoading ? (
          <Flex align="center" justify="center" py="9" gap="2">
            <Loader2 size={18} className="animate-spin" style={{ color: "var(--jade-11)" }} />
            <Text size="2" color="gray">
              Loading conversation history...
            </Text>
          </Flex>
        ) : messages.length === 0 ? (
          <Flex
            direction="column"
            align="center"
            justify="center"
            py="9"
            gap="1"
            style={{ textAlign: "center" }}
          >
            <Text size="2" weight="medium" color="gray">
              No messages in this session yet
            </Text>
            <Text size="1" color="gray">
              Send a message below to start assisting {customerDisplay}.
            </Text>
          </Flex>
        ) : (
          <div className="flex flex-col">
            {messages.map((msg, idx) => {
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const msgDate = new Date(msg.createdAt);
              const prevDate = prevMsg ? new Date(prevMsg.createdAt) : null;
              const isNewDay = !prevDate || !isSameDay(msgDate, prevDate);
              const isDifferentSession = Boolean(
                prevMsg && msg.sessionId && prevMsg.sessionId && prevMsg.sessionId !== msg.sessionId
              );

              // Match form prompt card or FORM_SUBMISSION system pill to its ticket
              let submittedTicket: SubmittedTicketRef | null = null;
              const msgMeta = (msg.metadata as Record<string, unknown> | null) || null;
              if (msg.senderType === "SYSTEM") {
                if (typeof msgMeta?.ticketId === "string") {
                  submittedTicket = {
                    ticketId: msgMeta.ticketId,
                    ticketNumber:
                      typeof msgMeta.ticketNumber === "string"
                        ? msgMeta.ticketNumber
                        : undefined,
                  };
                } else {
                  const ticketMatch = msg.content.match(/Ticket\s+#([A-Z0-9-]+)/i);
                  if (ticketMatch) {
                    const matched = customerTickets.find(
                      (t) => t.ticketNumber.toLowerCase() === ticketMatch[1].toLowerCase()
                    );
                    if (matched) {
                      submittedTicket = {
                        ticketId: matched.id,
                        ticketNumber: matched.ticketNumber,
                      };
                    }
                  }
                }
              } else if (msgMeta?.formTemplateId) {
                const formTemplateIdStr = String(msgMeta.formTemplateId);
                const afterSlice = messages.slice(idx + 1);
                const nextFormIdx = afterSlice.findIndex(
                  (after) =>
                    after.senderType !== "SYSTEM" &&
                    Boolean((after.metadata as Record<string, unknown> | null)?.formTemplateId)
                );
                const relevantSlice = nextFormIdx >= 0 ? afterSlice.slice(0, nextFormIdx) : afterSlice;
                const submissionMsg = relevantSlice.find((after) => {
                  if (after.senderType !== "SYSTEM") return false;
                  const afterMeta = (after.metadata as Record<string, unknown> | null) || null;
                  if (
                    afterMeta?.type === "FORM_SUBMISSION" &&
                    (!afterMeta?.formTemplateId ||
                      String(afterMeta.formTemplateId) === formTemplateIdStr)
                  ) {
                    return true;
                  }
                  return /Customer submitted form/i.test(after.content);
                });
                const submissionMeta = (submissionMsg?.metadata as Record<string, unknown> | null) || null;
                if (typeof submissionMeta?.ticketId === "string") {
                  submittedTicket = {
                    ticketId: submissionMeta.ticketId,
                    ticketNumber:
                      typeof submissionMeta.ticketNumber === "string"
                        ? submissionMeta.ticketNumber
                        : undefined,
                  };
                } else if (submissionMsg) {
                  const ticketMatch = submissionMsg.content.match(/Ticket\s+#([A-Z0-9-]+)/i);
                  if (ticketMatch) {
                    const matched = customerTickets.find(
                      (t) => t.ticketNumber.toLowerCase() === ticketMatch[1].toLowerCase()
                    );
                    if (matched) {
                      submittedTicket = {
                        ticketId: matched.id,
                        ticketNumber: matched.ticketNumber,
                      };
                    }
                  }
                }
                if (!submittedTicket && msg.sessionId) {
                  const matchedBySession = customerTickets.find(
                    (t) =>
                      t.sessionId === msg.sessionId &&
                      t.formTemplateId === formTemplateIdStr
                  );
                  if (matchedBySession) {
                    submittedTicket = {
                      ticketId: matchedBySession.id,
                      ticketNumber: matchedBySession.ticketNumber,
                    };
                  }
                }
              }

            return (
                <div key={msg.id} className="flex flex-col w-full">
                  {isNewDay && (
                    <div className="flex items-center justify-center my-3 select-none">
                      <span
                        style={{
                          backgroundColor: "var(--gray-3)",
                          color: "var(--gray-11)",
                          border: "1px solid var(--gray-a4)",
                          boxShadow: "0 1px 2px rgba(0, 0, 0, 0.04)",
                        }}
                        className="text-[11px] font-medium px-3 py-0.5 rounded-full select-none"
                      >
                        {formatDateDivider(msg.createdAt)}
                      </span>
                    </div>
                  )}
                  {isDifferentSession && (
                    <div className="flex items-center gap-3 my-2.5 select-none">
                      <div className="flex-1 h-px bg-gray-200" />
                      <span
                        style={{
                          backgroundColor: "var(--gray-3)",
                          color: "var(--gray-11)",
                          border: "1px solid var(--gray-a4)",
                        }}
                        className="text-[10px] font-medium px-2.5 py-0.5 rounded-full"
                      >
                        New Conversation Session
                      </span>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>
                  )}
                  <ChatMessageItem
                    message={msg}
                    customerName={customerDisplay}
                    submittedTicket={submittedTicket}
                    openingTicketId={openingTicketId}
                    onOpenTicket={handleOpenTicketById}
                  />
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Message Composer */}
      <ChatComposer
        onSendMessage={handleSendMessage}
        disabled={isResolvedOrClosed}
        disabledReason="This conversation is resolved. No further messages can be sent in this session."
      />

      {/* Resolve Confirmation Dialog */}
      <ConfirmDialog
        open={resolveConfirmOpen}
        onOpenChange={setResolveConfirmOpen}
        title="Resolve Conversation"
        description={`Are you sure you want to mark the conversation with ${customerDisplay} as resolved?`}
        confirmLabel={isResolving ? "Resolving..." : "Resolve Conversation"}
        onConfirm={() => void handleConfirmResolve()}
        busy={isResolving}
      />

      {/* In-Stream Ticket Detail Modal */}
      <TicketDetailModal
        open={ticketModalOpen}
        onOpenChange={setTicketModalOpen}
        ticket={selectedTicket}
        onTicketUpdated={(updated) => setSelectedTicket(updated)}
      />
    </Flex>

    {/* Column 3: Customer Context Drawer (Desktop: right side column with smooth animation) */}
    <Box
      display={{ initial: "none", lg: "block" }}
      style={{
        width: isDesktopInfoOpen ? "340px" : "0px",
        minWidth: 0,
        height: "100%",
        flexShrink: 0,
        overflow: "hidden",
        opacity: isDesktopInfoOpen ? 1 : 0,
        pointerEvents: isDesktopInfoOpen ? "auto" : "none",
        transition: "width 200ms cubic-bezier(0.16, 1, 0.3, 1), opacity 150ms ease",
        contain: "layout paint",
      }}
    >
      <div style={{ width: "340px", height: "100%" }}>
        <CustomerContextDrawer
          session={active}
          onClose={() => setIsDesktopInfoOpen(false)}
          onTransferClick={() => setTransferModalOpen(true)}
          onResolveClick={() => setResolveConfirmOpen(true)}
          groups={groups}
          currentGroupId={groupAssignments[active.id] || null}
          onGroupsUpdated={onGroupsUpdated}
        />
      </div>
    </Box>

    {/* Mobile Drawer Overlay when < lg with smooth slide transition */}
    <Box
      display={{ initial: "block", lg: "none" }}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 60,
        pointerEvents: isMobileInfoOpen ? "auto" : "none",
        visibility: isMobileInfoOpen ? "visible" : "hidden",
        transition: "visibility 200ms ease",
      }}
    >
      {/* Backdrop */}
      <div
        onClick={() => setIsMobileInfoOpen(false)}
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
          opacity: isMobileInfoOpen ? 1 : 0,
          transition: "opacity 200ms ease",
        }}
      />
      {/* Sliding Drawer */}
      <div
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          maxWidth: "360px",
          height: "100dvh",
          maxHeight: "100dvh",
          backgroundColor: "var(--color-surface)",
          boxShadow: "-4px 0 20px rgba(0,0,0,0.15)",
          transform: isMobileInfoOpen ? "translateX(0)" : "translateX(100%)",
          transition: "transform 200ms cubic-bezier(0.16, 1, 0.3, 1)",
          zIndex: 61,
        }}
      >
        <CustomerContextDrawer
          session={active}
          onClose={() => setIsMobileInfoOpen(false)}
          onTransferClick={() => setTransferModalOpen(true)}
          onResolveClick={() => setResolveConfirmOpen(true)}
          groups={groups}
          currentGroupId={groupAssignments[active.id] || null}
          onGroupsUpdated={onGroupsUpdated}
        />
      </div>
    </Box>

    {/* Transfer Chat Modal */}
    <TransferChatModal
      open={transferModalOpen}
      onOpenChange={setTransferModalOpen}
      session={active}
      onTransferSuccess={handleTransferSuccess}
    />
  </Flex>
  );
}
