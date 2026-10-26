"use client";

import { useMemo } from "react";
import { Box, Flex, Text, TextField, Badge, IconButton } from "@radix-ui/themes";
import {
  Search,
  X,
  MessageSquare,
  RefreshCw,
  User as UserIcon,
} from "lucide-react";
import type { ConversationSessionDTO, SessionStatusType } from "../types";
import { getCustomerDisplayName, formatPhoneNumber } from "../utils/format";

export type FilterTabKey = "ALL" | "QUEUED" | "ACTIVE" | "RESOLVED";

interface ConversationListPaneProps {
  sessions: ConversationSessionDTO[];
  selectedSessionId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: FilterTabKey;
  onFilterChange: (f: FilterTabKey) => void;
  onSelectSession: (session: ConversationSessionDTO) => void;
  onRefresh: () => void;
  isLoading: boolean;
  isRefreshing: boolean;
  isRealtimeConnected: boolean;
}

function formatShortTimestamp(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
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
  const isRealName =
    name &&
    name.trim().length > 0 &&
    name.toLowerCase() !== "qontak test" &&
    name.toLowerCase() !== "models::systemaccount";

  if (isRealName) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.trim().slice(0, 2).toUpperCase();
  }
  if (phone && phone.trim().length >= 2) {
    return phone.trim().slice(-2);
  }
  return "WA";
}

export function ConversationListPane({
  sessions,
  selectedSessionId,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  onSelectSession,
  onRefresh,
  isLoading,
  isRefreshing,
  isRealtimeConnected,
}: ConversationListPaneProps) {
  const counts = useMemo(() => {
    const result = {
      ALL: sessions.length,
      QUEUED: 0,
      ACTIVE: 0,
      RESOLVED: 0,
    };
    for (const s of sessions) {
      if (s.status === "QUEUED" || s.status === "BOT") result.QUEUED += 1;
      else if (s.status === "ACTIVE") result.ACTIVE += 1;
      else if (s.status === "RESOLVED" || s.status === "CLOSED") result.RESOLVED += 1;
    }
    return result;
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (activeFilter === "QUEUED" && s.status !== "QUEUED" && s.status !== "BOT") {
        return false;
      }
      if (activeFilter === "ACTIVE" && s.status !== "ACTIVE") {
        return false;
      }
      if (
        activeFilter === "RESOLVED" &&
        s.status !== "RESOLVED" &&
        s.status !== "CLOSED"
      ) {
        return false;
      }

      if (searchQuery.trim().length > 0) {
        const q = searchQuery.trim().toLowerCase();
        const nameMatch = s.customer.name?.toLowerCase().includes(q);
        const phoneMatch = s.customer.phoneNumber?.toLowerCase().includes(q);
        const uniqMatch = s.customer.accountUniqId.toLowerCase().includes(q);
        const msgMatch = s.latestMessage?.content.toLowerCase().includes(q);
        return Boolean(nameMatch || phoneMatch || uniqMatch || msgMatch);
      }

      return true;
    });
  }, [sessions, activeFilter, searchQuery]);

  const filterTabs: { key: FilterTabKey; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: counts.ALL },
    { key: "QUEUED", label: "Queued", count: counts.QUEUED },
    { key: "ACTIVE", label: "Active", count: counts.ACTIVE },
    { key: "RESOLVED", label: "Resolved", count: counts.RESOLVED },
  ];

  return (
    <Flex
      direction="column"
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "var(--color-surface)",
        borderRight: "1px solid var(--gray-a4)",
      }}
    >
      {/* Top Header */}
      <Box
        px="4"
        py="3"
        style={{
          borderBottom: "1px solid var(--gray-a3)",
        }}
      >
        <Flex justify="between" align="center" mb="3">
          <Flex align="center" gap="2">
            <MessageSquare size={18} style={{ color: "var(--jade-11)" }} />
            <Text size="3" weight="medium">
              Conversations
            </Text>
            <span
              title={isRealtimeConnected ? "Real-time connected" : "Real-time offline"}
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "9999px",
                backgroundColor: isRealtimeConnected ? "var(--jade-9)" : "var(--gray-7)",
                display: "inline-block",
              }}
            />
          </Flex>

          <IconButton
            size="1"
            variant="ghost"
            color="gray"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh conversations"
            title="Refresh conversations"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
          </IconButton>
        </Flex>

        {/* Search Input */}
        <TextField.Root
          size="2"
          placeholder="Search customer, phone, or message..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        >
          <TextField.Slot>
            <Search size={14} style={{ color: "var(--gray-9)" }} />
          </TextField.Slot>
          {searchQuery && (
            <TextField.Slot>
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
              >
                <X size={13} />
              </IconButton>
            </TextField.Slot>
          )}
        </TextField.Root>

        {/* Filter Pills */}
        <Flex gap="1" mt="3" wrap="wrap">
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onFilterChange(tab.key)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "var(--radius-2)",
                  fontSize: "12px",
                  fontWeight: isActive ? 600 : 500,
                  border: isActive
                    ? "1px solid var(--jade-7)"
                    : "1px solid transparent",
                  backgroundColor: isActive ? "var(--jade-a3)" : "var(--gray-a2)",
                  color: isActive ? "var(--jade-11)" : "var(--gray-11)",
                  cursor: "pointer",
                  transition: "all 150ms ease",
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    fontSize: "11px",
                    fontVariantNumeric: "tabular-nums",
                    opacity: isActive ? 0.95 : 0.7,
                  }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </Flex>
      </Box>

      {/* Session List Body */}
      <Box style={{ flex: 1, overflowY: "auto" }}>
        {isLoading ? (
          <Flex direction="column" gap="2" p="4">
            {[1, 2, 3, 4].map((idx) => (
              <Box
                key={idx}
                p="3"
                style={{
                  borderRadius: "var(--radius-2)",
                  backgroundColor: "var(--gray-a2)",
                  height: "68px",
                }}
              />
            ))}
          </Flex>
        ) : filteredSessions.length === 0 ? (
          <Flex
            direction="column"
            align="center"
            justify="center"
            py="9"
            px="4"
            gap="2"
            style={{ textAlign: "center" }}
          >
            <UserIcon size={28} style={{ color: "var(--gray-7)" }} />
            <Text size="2" weight="medium" color="gray">
              {searchQuery ? "No matching conversations" : "No conversations in this queue"}
            </Text>
            <Text size="1" color="gray">
              {searchQuery
                ? "Try searching with a different name or phone number."
                : "Incoming customer chats from WhatsApp will appear here automatically."}
            </Text>
          </Flex>
        ) : (
          <Flex direction="column">
            {filteredSessions.map((session) => {
              const isSelected = session.id === selectedSessionId;
              const hasUnread = session.unreadCount > 0;
              const displayName = getCustomerDisplayName(session.customer);
              const hasRealName =
                session.customer.name &&
                session.customer.name.trim().length > 0 &&
                session.customer.name.toLowerCase() !== "qontak test" &&
                session.customer.name.toLowerCase() !== "models::systemaccount";
              const displayPhone = hasRealName
                ? formatPhoneNumber(session.customer.phoneNumber || session.customer.accountUniqId)
                : null;
              const lastMsg = session.latestMessage;

              return (
                <div
                  key={session.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectSession(session)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectSession(session);
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "12px",
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--gray-a3)",
                    cursor: "pointer",
                    backgroundColor: isSelected
                      ? "var(--jade-a3)"
                      : hasUnread
                        ? "var(--jade-a1)"
                        : "transparent",
                    borderLeft: isSelected
                      ? "3px solid var(--jade-9)"
                      : "3px solid transparent",
                    transition: "background-color 140ms ease",
                  }}
                >
                  {/* Customer Avatar */}
                  <div style={{ position: "relative", flexShrink: 0, marginTop: "2px" }}>
                    <div
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "10px",
                        backgroundColor: isSelected ? "var(--jade-9)" : "var(--jade-a3)",
                        color: isSelected ? "#ffffff" : "var(--jade-11)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 600,
                        fontSize: "13px",
                        border: "1px solid var(--jade-a5)",
                      }}
                    >
                      {getInitials(session.customer.name, session.customer.phoneNumber)}
                    </div>
                    {hasUnread && (
                      <span
                        style={{
                          position: "absolute",
                          top: "-3px",
                          right: "-3px",
                          width: "10px",
                          height: "10px",
                          borderRadius: "9999px",
                          backgroundColor: "var(--jade-9)",
                          border: "2px solid var(--color-surface)",
                        }}
                      />
                    )}
                  </div>

                  {/* Session Details */}
                  <Flex direction="column" gap="1" style={{ flex: 1, minWidth: 0 }}>
                    <Flex justify="between" align="center" gap="2">
                      <Text
                        size="2"
                        weight={hasUnread || isSelected ? "bold" : "medium"}
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {displayName}
                      </Text>

                      <Text
                        size="1"
                        color="gray"
                        style={{
                          flexShrink: 0,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {formatShortTimestamp(lastMsg?.createdAt || session.updatedAt)}
                      </Text>
                    </Flex>

                    <Flex align="center" gap="1" wrap="wrap">
                      <Badge
                        size="1"
                        variant="soft"
                        color={getStatusBadgeColor(session.status)}
                      >
                        {session.status}
                      </Badge>
                      {session.serviceCategory && (
                        <Badge size="1" variant="surface" color="gray">
                          {session.serviceCategory}
                        </Badge>
                      )}
                      {displayPhone && (
                        <Text
                          size="1"
                          color="gray"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          • {displayPhone}
                        </Text>
                      )}
                    </Flex>

                    <Flex justify="between" align="center" gap="2" pt="1">
                      <Text
                        size="1"
                        color={hasUnread ? undefined : "gray"}
                        weight={hasUnread ? "medium" : "regular"}
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          flex: 1,
                        }}
                      >
                        {lastMsg ? (
                          <>
                            {lastMsg.senderType === "AGENT" && (
                              <span style={{ color: "var(--jade-11)", fontWeight: 500 }}>
                                {lastMsg.senderName || "Agent"}:{" "}
                              </span>
                            )}
                            {lastMsg.content}
                          </>
                        ) : (
                          <span style={{ fontStyle: "italic" }}>No messages yet</span>
                        )}
                      </Text>

                      {hasUnread && (
                        <Badge
                          size="1"
                          variant="solid"
                          color="jade"
                          radius="full"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {session.unreadCount > 99 ? "99+" : session.unreadCount}
                        </Badge>
                      )}
                    </Flex>
                  </Flex>
                </div>
              );
            })}
          </Flex>
        )}
      </Box>
    </Flex>
  );
}

