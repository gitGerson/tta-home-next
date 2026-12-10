"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Flex,
  Text,
  TextField,
  Badge,
  IconButton,
  Avatar,
  Tooltip,
} from "@radix-ui/themes";
import {
  Search,
  X,
  MessageSquare,
  RefreshCw,
  User as UserIcon,
  Image as ImageIcon,
  FileText as FileIcon,
  Menu,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import type {
  ConversationGroupDTO,
  ConversationSessionDTO,
  MessageDTO,
} from "../types";
import { getGroupColorStyle } from "../utils/group-colors";
import { getCustomerDisplayName, formatPhoneNumber, getCustomerInitials } from "../utils/format";

export type FilterTabKey = "ALL" | "QUEUED" | "ACTIVE" | "RESOLVED";

interface ConversationListPaneProps {
  sessions: ConversationSessionDTO[];
  selectedSessionId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: FilterTabKey;
  onFilterChange: (f: FilterTabKey) => void;
  groups?: ConversationGroupDTO[];
  groupAssignments?: Record<string, string>;
  activeGroupFilter?: string;
  onGroupFilterChange?: (groupId: string) => void;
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

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return "Yesterday";
  }

  return date.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
}

function getInitials(name?: string | null, phone?: string | null): string {
  return getCustomerInitials(name, phone);
}
function _unusedInitials(name?: string, phone?: string) {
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

function stripHtml(html: string): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function getSessionSnippet(msg?: MessageDTO | null): {
  text: string;
  isMedia: boolean;
  mediaType?: "image" | "file";
} {
  if (!msg) {
    return { text: "No messages yet", isMedia: false };
  }

  const isAgent = msg.senderType === "AGENT";
  const agentPrefix = isAgent ? "You: " : "";
  const plainText = stripHtml(msg.content || "")
    .replace(/\s+/g, " ")
    .trim();

  if (plainText.length > 0) {
    const maxLen = isAgent ? 32 : 38;
    const trimmed =
      plainText.length > maxLen ? `${plainText.slice(0, maxLen).trim()}...` : plainText;
    return { text: `${agentPrefix}${trimmed}`, isMedia: false };
  }

  if (msg.mediaUrl) {
    const meta = msg.metadata as { type?: string; mimeType?: string } | undefined;
    const isImage =
      meta?.type === "image" ||
      meta?.mimeType?.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif)$/i.test(msg.mediaUrl);

    if (isImage) {
      return { text: isAgent ? "You sent a photo" : "Photo", isMedia: true, mediaType: "image" };
    }
    return { text: isAgent ? "You sent a file" : "Document", isMedia: true, mediaType: "file" };
  }

  return { text: "New message", isMedia: false };
}

interface InteractivePillBadgeProps {
  isExpanded: boolean;
  onToggle: (e: React.MouseEvent) => void;
  tooltipText: string;
  circleContent: React.ReactNode;
  expandedContent: React.ReactNode;
  bgVar: string;
  textVar: string;
  borderVar: string;
  isSolidDotOnShrink?: boolean;
}

function InteractivePillBadge({
  isExpanded,
  onToggle,
  tooltipText,
  circleContent,
  expandedContent,
  bgVar,
  textVar,
  borderVar,
  isSolidDotOnShrink = false,
}: InteractivePillBadgeProps) {
  return (
    <Tooltip content={tooltipText}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          height: "17px",
          minWidth: isExpanded ? "auto" : isSolidDotOnShrink ? "13px" : "17px",
          padding: isExpanded ? "0 6px" : "0",
          borderRadius: "9999px",
          backgroundColor: isExpanded
            ? bgVar
            : isSolidDotOnShrink
              ? "transparent"
              : bgVar,
          color: textVar,
          border: isExpanded
            ? `1px solid ${borderVar}`
            : isSolidDotOnShrink
              ? "none"
              : `1px solid ${borderVar}`,
          fontSize: "10px",
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 180ms cubic-bezier(0.16, 1, 0.3, 1)",
          overflow: "hidden",
          whiteSpace: "nowrap",
          userSelect: "none",
          flexShrink: 0,
          lineHeight: 1,
          outline: "none",
        }}
      >
        {isExpanded ? expandedContent : circleContent}
      </button>
    </Tooltip>
  );
}

export function ConversationListPane({
  sessions,
  selectedSessionId,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  groups = [],
  groupAssignments = {},
  activeGroupFilter = "ALL",
  onGroupFilterChange,
  onSelectSession,
  onRefresh,
  isLoading,
  isRefreshing,
  isRealtimeConnected,
}: ConversationListPaneProps) {
  const { openMobileSidebar } = useSidebar();

  // Global expanded state for all badges across the conversation list
  const [isAllBadgesExpanded, setIsAllBadgesExpanded] = useState<boolean>(false);

  const handleToggleAllBadges = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsAllBadgesExpanded((prev) => !prev);
  };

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

      if (activeGroupFilter !== "ALL") {
        if (groupAssignments[s.id] !== activeGroupFilter) {
          return false;
        }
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
  }, [sessions, activeFilter, activeGroupFilter, groupAssignments, searchQuery]);

  const groupMap = useMemo(() => {
    const map = new Map<string, ConversationGroupDTO>();
    for (const g of groups) {
      map.set(g.id, g);
    }
    return map;
  }, [groups]);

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
          <Flex align="center" gap="2" style={{ minWidth: 0 }}>
            <Flex
              align="center"
              justify="center"
              display={{ initial: "flex", md: "none" }}
              style={{ flexShrink: 0 }}
            >
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={openMobileSidebar}
                aria-label="Open Navigation Menu"
                style={{
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "28px",
                  height: "28px",
                  marginLeft: "-4px",
                }}
              >
                <Menu size={18} />
              </IconButton>
            </Flex>

            <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
              <MessageSquare size={18} style={{ color: "var(--jade-11)", flexShrink: 0 }} />
              <Text size="3" weight="bold" style={{ lineHeight: 1 }}>
                Live Chat Customers
              </Text>
              <span
                title={isRealtimeConnected ? "Real-time connected" : "Real-time offline"}
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "9999px",
                  backgroundColor: isRealtimeConnected ? "var(--jade-9)" : "var(--gray-7)",
                  display: "inline-block",
                  flexShrink: 0,
                }}
              />
            </Flex>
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

        {/* Filter Tabs (Proportional Flex Segmented Bar — prevents clipping on narrow pane) */}
        <Box mt="3">
          <div
            role="tablist"
            aria-label="Filter conversations by status"
            style={{
              display: "flex",
              alignItems: "center",
              width: "100%",
              padding: "3px",
              borderRadius: "var(--radius-3)",
              backgroundColor: "var(--gray-a3)",
              border: "1px solid var(--gray-a4)",
              gap: "2px",
              boxSizing: "border-box",
            }}
          >
            {filterTabs.map((tab) => {
              const isTabActive = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  onClick={() => onFilterChange(tab.key)}
                  style={{
                    flex: "1 1 auto",
                    minWidth: 0,
                    height: "26px",
                    padding: "0 6px",
                    borderRadius: "calc(var(--radius-3) - 2px)",
                    border: isTabActive ? "1px solid var(--gray-a5)" : "1px solid transparent",
                    backgroundColor: isTabActive ? "var(--color-surface)" : "transparent",
                    color: isTabActive ? "var(--gray-12)" : "var(--gray-11)",
                    boxShadow: isTabActive ? "0 1px 2px rgba(0, 0, 0, 0.06)" : "none",
                    fontSize: "11.5px",
                    fontWeight: isTabActive ? 600 : 500,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "4px",
                    whiteSpace: "nowrap",
                    cursor: "pointer",
                    transition: "all 140ms ease",
                  }}
                >
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                        padding: "0 4px",
                        borderRadius: "9999px",
                        backgroundColor: isTabActive ? "var(--jade-a3)" : "var(--gray-a4)",
                        color: isTabActive ? "var(--jade-11)" : "var(--gray-11)",
                        lineHeight: "15px",
                      }}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Box>

        {/* Per-User Conversation Group Filter Bar (horizontally scrollable) */}
        {groups.length > 0 && onGroupFilterChange && (
          <Box mt="2">
            <div
              role="tablist"
              aria-label="Filter conversations by group"
              className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5"
              style={{ width: "100%" }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeGroupFilter === "ALL"}
                onClick={() => onGroupFilterChange("ALL")}
                style={{
                  flexShrink: 0,
                  height: "24px",
                  padding: "0 9px",
                  borderRadius: "9999px",
                  border:
                    activeGroupFilter === "ALL"
                      ? "1px solid var(--gray-a6)"
                      : "1px solid var(--gray-a4)",
                  backgroundColor:
                    activeGroupFilter === "ALL" ? "var(--gray-a3)" : "transparent",
                  color: activeGroupFilter === "ALL" ? "var(--gray-12)" : "var(--gray-11)",
                  fontSize: "11px",
                  fontWeight: activeGroupFilter === "ALL" ? 600 : 500,
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
              >
                All Groups
              </button>

              {groups.map((g) => {
                const isGroupActive = activeGroupFilter === g.id;
                const c = getGroupColorStyle(g.color);
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={isGroupActive}
                    onClick={() =>
                      onGroupFilterChange(isGroupActive ? "ALL" : g.id)
                    }
                    style={{
                      flexShrink: 0,
                      height: "24px",
                      padding: "0 9px",
                      borderRadius: "9999px",
                      border: `1px solid ${isGroupActive ? c.borderAccent : c.pillBorder}`,
                      backgroundColor: isGroupActive ? c.pillBg : "transparent",
                      color: isGroupActive ? c.pillText : "var(--gray-11)",
                      fontSize: "11px",
                      fontWeight: isGroupActive ? 600 : 500,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      whiteSpace: "nowrap",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        width: "7px",
                        height: "7px",
                        borderRadius: "9999px",
                        backgroundColor: c.swatch,
                        flexShrink: 0,
                      }}
                    />
                    <span>{g.name}</span>
                    {g.count > 0 && (
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: 700,
                          fontVariantNumeric: "tabular-nums",
                          opacity: 0.8,
                        }}
                      >
                        {g.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </Box>
        )}
      </Box>

      {/* Session List */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        {isLoading ? (
          <Flex direction="column" gap="2" p="3">
            {[1, 2, 3, 4, 5].map((idx) => (
              <Box
                key={idx}
                p="3"
                style={{
                  borderRadius: "var(--radius-3)",
                  backgroundColor: "var(--gray-a2)",
                  height: "72px",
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
            <Box
              p="3"
              style={{
                borderRadius: "9999px",
                backgroundColor: "var(--gray-a2)",
                color: "var(--gray-9)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "4px",
              }}
            >
              <UserIcon size={22} />
            </Box>
            <Text size="2" weight="medium" color="gray">
              {searchQuery ? "No matching conversations" : "No conversations in this queue"}
            </Text>
            <Text size="1" color="gray" style={{ maxWidth: "260px" }}>
              {searchQuery
                ? "Try searching with a different name or phone number."
                : "Incoming customer chats from WhatsApp will appear here automatically."}
            </Text>
          </Flex>
        ) : (
          <Flex direction="column" style={{ width: "100%", minWidth: 0 }}>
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
              const snippet = getSessionSnippet(lastMsg);
              const assignedGroupId = groupAssignments[session.id];
              const assignedGroup = assignedGroupId ? groupMap.get(assignedGroupId) : undefined;
              const groupStyle = assignedGroup ? getGroupColorStyle(assignedGroup.color) : null;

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
                    width: "100%",
                    minWidth: 0,
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    alignItems: "flex-start",
                    textAlign: "left",
                    gap: "12px",
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--gray-a3)",
                    cursor: "pointer",
                    backgroundColor: isSelected
                      ? groupStyle
                        ? groupStyle.pillBg
                        : "var(--gray-a3)"
                      : groupStyle
                        ? groupStyle.rowBg
                        : "transparent",
                    borderLeft: isSelected
                      ? `4px solid ${groupStyle ? groupStyle.borderAccent : "var(--jade-9)"}`
                      : groupStyle
                        ? `3px solid ${groupStyle.borderAccent}`
                        : "3px solid transparent",
                    transition: "background-color 120ms ease",
                    outline: "none",
                    overflow: "hidden",
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = groupStyle
                        ? groupStyle.pillBg
                        : "var(--gray-a2)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = groupStyle
                        ? groupStyle.rowBg
                        : "transparent";
                    }
                  }}
                >
                  {/* Radix Customer Avatar with Unread Dot */}
                  <div style={{ position: "relative", flexShrink: 0, marginTop: "2px" }}>
                    <Avatar
                      size="3"
                      radius="full"
                      fallback={getInitials(session.customer.name, session.customer.phoneNumber)}
                      color={
                        groupStyle
                          ? groupStyle.radixColor
                          : session.status === "ACTIVE"
                            ? "jade"
                            : "gray"
                      }
                      variant={isSelected ? "solid" : "soft"}
                    />
                    {hasUnread && (
                      <span
                        style={{
                          position: "absolute",
                          top: "-1px",
                          right: "-1px",
                          width: "9px",
                          height: "9px",
                          borderRadius: "9999px",
                          backgroundColor: "var(--jade-9)",
                          border: "2px solid var(--color-surface)",
                        }}
                      />
                    )}
                  </div>

                  {/* 3-Tier Clean Information Hierarchy */}
                  <Flex direction="column" gap="1" style={{ flex: 1, minWidth: 0, width: "100%" }}>
                    {/* Row 1: Name, Interactive Badges, and Timestamp */}
                    <Flex justify="between" align="center" gap="2" style={{ width: "100%", minWidth: 0 }}>
                      <Flex
                        align="center"
                        style={{
                          minWidth: 0,
                          flex: 1,
                          gap: "8px",
                          overflow: "hidden",
                        }}
                      >
                        <Text
                          size="2"
                          truncate
                          weight={hasUnread || isSelected ? "bold" : "medium"}
                          style={{
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            color: "var(--gray-12)",
                            minWidth: 0,
                          }}
                        >
                          {displayName}
                        </Text>

                        {/* Badges container with explicit gap */}
                        <Flex align="center" style={{ gap: "5px", flexShrink: 0 }}>
                          {/* Interactive Status Pill/Circle Badge (Solid single colored dot on shrink) */}
                          <InteractivePillBadge
                            isExpanded={isAllBadgesExpanded}
                            onToggle={handleToggleAllBadges}
                            isSolidDotOnShrink={true}
                            tooltipText={`Status: ${session.status === "ACTIVE" ? "Active" : session.status === "QUEUED" ? "Queued" : session.status === "BOT" ? "Bot" : "Resolved"} • Click to ${isAllBadgesExpanded ? "collapse all" : "expand all"}`}
                            bgVar={
                              session.status === "ACTIVE"
                                ? "var(--jade-a3)"
                                : session.status === "QUEUED"
                                  ? "var(--amber-a3)"
                                  : session.status === "BOT"
                                    ? "var(--blue-a3)"
                                    : "var(--gray-a3)"
                            }
                            textVar={
                              session.status === "ACTIVE"
                                ? "var(--jade-11)"
                                : session.status === "QUEUED"
                                  ? "var(--amber-11)"
                                  : session.status === "BOT"
                                    ? "var(--blue-11)"
                                    : "var(--gray-11)"
                            }
                            borderVar={
                              session.status === "ACTIVE"
                                ? "var(--jade-a5)"
                                : session.status === "QUEUED"
                                  ? "var(--amber-a5)"
                                  : session.status === "BOT"
                                    ? "var(--blue-a5)"
                                    : "var(--gray-a5)"
                            }
                            circleContent={
                              <span
                                style={{
                                  width: "9px",
                                  height: "9px",
                                  borderRadius: "9999px",
                                  backgroundColor:
                                    session.status === "ACTIVE"
                                      ? "var(--jade-9)"
                                      : session.status === "QUEUED"
                                        ? "var(--amber-9)"
                                        : session.status === "BOT"
                                          ? "var(--blue-9)"
                                          : "var(--gray-8)",
                                  display: "inline-block",
                                }}
                              />
                            }
                            expandedContent={
                              <Flex align="center" gap="1">
                                <span
                                  style={{
                                    width: "5px",
                                    height: "5px",
                                    borderRadius: "9999px",
                                    backgroundColor:
                                      session.status === "ACTIVE"
                                        ? "var(--jade-9)"
                                        : session.status === "QUEUED"
                                          ? "var(--amber-9)"
                                          : session.status === "BOT"
                                            ? "var(--blue-9)"
                                            : "var(--gray-8)",
                                    display: "inline-block",
                                  }}
                                />
                                <span>
                                  {session.status === "ACTIVE"
                                    ? "Active"
                                    : session.status === "QUEUED"
                                      ? "Queued"
                                      : session.status === "BOT"
                                        ? "Bot"
                                        : "Resolved"}
                                </span>
                              </Flex>
                            }
                          />

                          {/* Interactive Category Pill/Circle Badge */}
                          {session.serviceCategory && (
                            <InteractivePillBadge
                              isExpanded={isAllBadgesExpanded}
                              onToggle={handleToggleAllBadges}
                              tooltipText={`Category: ${session.serviceCategory} • Click to ${isAllBadgesExpanded ? "collapse all" : "expand all"}`}
                              bgVar="var(--gray-a3)"
                              textVar="var(--gray-11)"
                              borderVar="var(--gray-a5)"
                              circleContent={
                                <span style={{ fontSize: "9px", fontWeight: 700, textTransform: "uppercase" }}>
                                  {session.serviceCategory[0]}
                                </span>
                              }
                              expandedContent={
                                <span style={{ textTransform: "capitalize" }}>
                                  {session.serviceCategory.toLowerCase()}
                                </span>
                              }
                            />
                          )}
                        </Flex>
                      </Flex>

                      <Text
                        size="1"
                        color="gray"
                        style={{
                          flexShrink: 0,
                          fontVariantNumeric: "tabular-nums",
                          fontSize: "11px",
                        }}
                      >
                        {formatShortTimestamp(lastMsg?.createdAt || session.updatedAt)}
                      </Text>
                    </Flex>

                    {/* Row 2: Message Snippet and Unread Counter */}
                    <Flex justify="between" align="center" gap="2" style={{ width: "100%", minWidth: 0 }}>
                      <Flex align="center" gap="1" style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
                        {snippet.isMedia && snippet.mediaType === "image" && (
                          <ImageIcon size={13} style={{ color: "var(--jade-11)", flexShrink: 0 }} />
                        )}
                        {snippet.isMedia && snippet.mediaType === "file" && (
                          <FileIcon size={13} style={{ color: "var(--jade-11)", flexShrink: 0 }} />
                        )}
                        <Text
                          size="1"
                          truncate
                          color={hasUnread ? undefined : "gray"}
                          weight={hasUnread ? "medium" : "regular"}
                          style={{
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            flex: "1 1 0%",
                            width: "0",
                            minWidth: 0,
                            maxWidth: "100%",
                            fontSize: "12px",
                            lineHeight: "18px",
                          }}
                        >
                          {snippet.text}
                        </Text>
                      </Flex>

                      {hasUnread && (
                        <Badge
                          size="1"
                          variant="solid"
                          color="jade"
                          radius="full"
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            flexShrink: 0,
                            padding: "0 5px",
                            minWidth: "18px",
                            height: "18px",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "10px",
                            fontWeight: 700,
                          }}
                        >
                          {session.unreadCount > 99 ? "99+" : session.unreadCount}
                        </Badge>
                      )}
                    </Flex>

                    {/* Row 3: Phone number */}
                    {displayPhone && (
                      <Text
                        size="1"
                        truncate
                        color="gray"
                        style={{
                          display: "block",
                          fontSize: "11px",
                          opacity: 0.75,
                          fontVariantNumeric: "tabular-nums",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          width: "100%",
                          minWidth: 0,
                        }}
                      >
                        {displayPhone}
                      </Text>
                    )}
                  </Flex>
                </div>
              );
            })}
          </Flex>
        )}
      </div>
    </Flex>
  );
}
