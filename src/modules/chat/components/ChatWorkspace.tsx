"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  IconButton,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  ArrowLeft,
  Download,
  Loader2,
  Menu,
  MessageSquarePlus,
  Search,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { AppDialog } from "@/components/overlays/AppDialog";
import {
  listChatUsersAction,
  listConversationsAction,
  listMessagesAction,
  markConversationReadAction,
  openDirectConversationAction,
} from "../actions";
import type {
  ChatAttachmentDTO,
  ChatConversationDTO,
  ChatMessageDTO,
  ChatRealtimeEvent,
  ChatReplyDTO,
  ChatUserDTO,
} from "../types";
import { stripChatHtml } from "../utils/chat-html";
import { ChatInput } from "./ChatInput";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ChatHintsButton } from "./ChatHintsButton";
import "./chat.css";

interface ChatWorkspaceProps {
  currentUserId: number;
  canSend: boolean;
  initialConversations: ChatConversationDTO[];
}

function displayLabel(user: ChatUserDTO): string {
  return user.displayName?.trim() || user.name || user.username;
}

function initialsOf(user: ChatUserDTO): string {
  const parts = displayLabel(user).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { day: "2-digit", month: "short" });
}

function lastMessagePreview(msg: ChatMessageDTO | null): string {
  if (!msg) return "No messages yet";
  const text = stripChatHtml(msg.content, 80);
  if (text) return text;
  if (msg.attachments.length > 0) {
    const first = msg.attachments[0];
    return msg.attachments.length === 1
      ? first.isImage
        ? "Photo"
        : first.fileName
      : `${msg.attachments.length} attachments`;
  }
  return "";
}

export function ChatWorkspace({
  currentUserId,
  canSend,
  initialConversations,
}: ChatWorkspaceProps) {
  const { openMobileSidebar } = useSidebar();

  const [conversations, setConversations] =
    useState<ChatConversationDTO[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChatReplyDTO | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const [typingByConv, setTypingByConv] = useState<Record<string, boolean>>({});
  const typingTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  // New chat modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [availableUsers, setAvailableUsers] = useState<ChatUserDTO[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Image preview lightbox
  const [previewImage, setPreviewImage] = useState<ChatAttachmentDTO | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<ChatConversationDTO[]>(initialConversations);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const label = displayLabel(c.peer).toLowerCase();
      return label.includes(q) || c.peer.username.toLowerCase().includes(q);
    });
  }, [conversations, searchQuery]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
    });
  }, []);

  const refreshConversations = useCallback(async () => {
    const res = await listConversationsAction();
    if (res.success) {
      setConversations(res.data);
    }
  }, []);

  const sendTypingPing = useCallback(
    async (conversationId: string, isTyping: boolean) => {
      if (!canSend) return;
      try {
        await fetch("/api/chat/typing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId, isTyping }),
        });
      } catch {
        // Ephemeral event
      }
    },
    [canSend]
  );

  const openConversation = useCallback(
    async (conversationId: string) => {
      setSelectedId(conversationId);
      setSendError(null);
      setReplyingTo(null);
      setLoadingMessages(true);
      const res = await listMessagesAction({ conversationId, limit: 50 });
      setLoadingMessages(false);
      if (res.success) {
        setMessages(res.data.messages);
        setHasMore(res.data.hasMore);
        setPeerLastReadAt(res.data.peerLastReadAt);
        scrollToBottom("auto");
      }

      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
      );
      await markConversationReadAction(conversationId);
    },
    [scrollToBottom]
  );

  const loadOlderMessages = async () => {
    if (!selectedId || !hasMore || loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    const oldestId = messages[0].id;
    const res = await listMessagesAction({
      conversationId: selectedId,
      limit: 50,
      before: oldestId,
    });
    setLoadingOlder(false);
    if (res.success) {
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const older = res.data.messages.filter((m) => !existingIds.has(m.id));
        return [...older, ...prev];
      });
      setHasMore(res.data.hasMore);
    }
  };

  // Realtime SSE stream
  useEffect(() => {
    const source = new EventSource("/api/chat/stream");
    const typingTimeouts = typingTimeoutsRef.current;

    const handleChatEvent = (evt: MessageEvent) => {
      let data: ChatRealtimeEvent;
      try {
        data = JSON.parse(evt.data) as ChatRealtimeEvent;
      } catch {
        return;
      }

      if (data.type === "typing") {
        if (data.userId === currentUserId) return;
        const convId = data.conversationId;
        const existing = typingTimeouts.get(convId);
        if (existing) clearTimeout(existing);

        setTypingByConv((prev) => ({ ...prev, [convId]: data.isTyping }));

        if (data.isTyping) {
          const timeout = setTimeout(() => {
            setTypingByConv((prev) => ({ ...prev, [convId]: false }));
            typingTimeouts.delete(convId);
          }, 4000);
          typingTimeouts.set(convId, timeout);
        } else {
          typingTimeouts.delete(convId);
        }
        return;
      }

      if (data.type === "conversation.read") {
        if (data.readerId === currentUserId) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === data.conversationId
                ? { ...c, unreadCount: 0, myLastReadAt: data.readAt }
                : c
            )
          );
        } else {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === data.conversationId
                ? { ...c, peerLastReadAt: data.readAt }
                : c
            )
          );
          if (selectedIdRef.current === data.conversationId) {
            setPeerLastReadAt(data.readAt);
          }
        }
        return;
      }

      if (data.type === "message.created") {
        const msg = data.message;
        const isActive = selectedIdRef.current === data.conversationId;
        const fromPeer = msg.senderId !== currentUserId;

        if (fromPeer) {
          const existing = typingTimeouts.get(data.conversationId);
          if (existing) {
            clearTimeout(existing);
            typingTimeouts.delete(data.conversationId);
          }
          setTypingByConv((prev) => ({ ...prev, [data.conversationId]: false }));
        }

        if (isActive) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          scrollToBottom("smooth");
          if (fromPeer) {
            void markConversationReadAction(data.conversationId);
          }
        }

        const exists = conversationsRef.current.some(
          (c) => c.id === data.conversationId
        );
        if (!exists) {
          void refreshConversations();
          return;
        }

        setConversations((prev) => {
          const updated = prev.map((c) => {
            if (c.id !== data.conversationId) return c;
            return {
              ...c,
              lastMessage: msg,
              lastMessageAt: msg.createdAt,
              unreadCount: isActive
                ? 0
                : fromPeer
                  ? c.unreadCount + 1
                  : c.unreadCount,
            };
          });
          return [...updated].sort((a, b) =>
            (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? "")
          );
        });
      }
    };

    source.addEventListener("chat", handleChatEvent);

    return () => {
      source.removeEventListener("chat", handleChatEvent);
      source.close();
      typingTimeouts.forEach((t) => clearTimeout(t));
      typingTimeouts.clear();
    };
  }, [currentUserId, refreshConversations, scrollToBottom]);

  // Load users for New Chat dialog
  useEffect(() => {
    if (!newChatOpen) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      const res = await listChatUsersAction(userSearch);
      if (!cancelled) {
        setLoadingUsers(false);
        if (res.success) setAvailableUsers(res.data);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [newChatOpen, userSearch]);

  const handleStartChatWithUser = async (peerUserId: number) => {
    const res = await openDirectConversationAction(peerUserId);
    if (!res.success) return;
    const conv = res.data;
    setConversations((prev) => {
      if (prev.some((c) => c.id === conv.id)) return prev;
      return [conv, ...prev];
    });
    setNewChatOpen(false);
    setUserSearch("");
    await openConversation(conv.id);
  };

  const handleSendMessage = async (payload: {
    content: string;
    files: File[];
    replyTo?: ChatReplyDTO | null;
  }): Promise<boolean> => {
    if (!selectedId || !canSend) return false;
    setSendError(null);

    try {
      const formData = new FormData();
      formData.append("conversationId", selectedId);
      formData.append("content", payload.content);
      if (payload.replyTo?.id) {
        formData.append("replyToId", payload.replyTo.id);
      }
      for (const file of payload.files) {
        formData.append("files", file);
      }

      const res = await fetch("/api/chat/messages", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setSendError(data.error || "Failed to send message.");
        return false;
      }

      const sentMsg = data.message as ChatMessageDTO;
      setMessages((prev) => {
        if (prev.some((m) => m.id === sentMsg.id)) return prev;
        return [...prev, sentMsg];
      });
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === selectedId
            ? {
                ...c,
                lastMessage: sentMsg,
                lastMessageAt: sentMsg.createdAt,
                unreadCount: 0,
              }
            : c
        );
        return [...updated].sort((a, b) =>
          (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? "")
        );
      });
      scrollToBottom("smooth");
      return true;
    } catch {
      setSendError("Network error while sending message.");
      return false;
    }
  };

  const isPeerTyping = selectedId ? Boolean(typingByConv[selectedId]) : false;

  return (
    <Flex
      style={{
        height: "100dvh",
        maxHeight: "100dvh",
        width: "100%",
        overflow: "hidden",
        backgroundColor: "var(--color-surface)",
      }}
    >
      {/* Left Pane: Conversation List */}
      <Flex
        direction="column"
        style={{
          width: "100%",
          maxWidth: "340px",
          borderRight: "1px solid var(--gray-a4)",
          backgroundColor: "var(--color-surface)",
          flexShrink: 0,
        }}
        className={selectedId ? "hidden md:flex" : "flex"}
      >
        <Flex
          align="center"
          justify="between"
          px="4"
          style={{
            height: "64px",
            borderBottom: "1px solid var(--gray-a3)",
            flexShrink: 0,
          }}
        >
          <Flex align="center" gap="2">
            <Box display={{ initial: "block", md: "none" }}>
              <IconButton
                size="2"
                variant="ghost"
                color="gray"
                onClick={openMobileSidebar}
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </IconButton>
            </Box>
            <Heading as="h1" size="4" weight="medium">
              Chat
            </Heading>
          </Flex>
          <IconButton
            size="2"
            variant="soft"
            color="jade"
            onClick={() => setNewChatOpen(true)}
            aria-label="Start new chat"
            title="New Chat"
            style={{ cursor: "pointer" }}
          >
            <MessageSquarePlus size={16} />
          </IconButton>
        </Flex>

        <Box p="3" style={{ borderBottom: "1px solid var(--gray-a3)" }}>
          <TextField.Root
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            size="2"
          >
            <TextField.Slot>
              <Search size={14} />
            </TextField.Slot>
          </TextField.Root>
        </Box>

        <Box style={{ flex: 1, overflowY: "auto" }}>
          {filteredConversations.length === 0 ? (
            <Flex
              direction="column"
              align="center"
              justify="center"
              gap="3"
              p="6"
              style={{ textAlign: "center" }}
            >
              <Text size="2" color="gray">
                {searchQuery
                  ? "No matching conversations."
                  : "No conversations yet. Start a direct chat with a colleague."}
              </Text>
              {!searchQuery && (
                <Button
                  size="2"
                  color="jade"
                  variant="soft"
                  onClick={() => setNewChatOpen(true)}
                  style={{ cursor: "pointer" }}
                >
                  <MessageSquarePlus size={15} />
                  <span>New Chat</span>
                </Button>
              )}
            </Flex>
          ) : (
            filteredConversations.map((conv) => {
              const active = conv.id === selectedId;
              const typing = Boolean(typingByConv[conv.id]);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => void openConversation(conv.id)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px 16px",
                    border: "none",
                    borderBottom: "1px solid var(--gray-a2)",
                    backgroundColor: active ? "var(--jade-a3)" : "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <Avatar
                    size="3"
                    radius="full"
                    color="jade"
                    variant="soft"
                    fallback={initialsOf(conv.peer)}
                  />
                  <Flex direction="column" gap="1" style={{ flex: 1, minWidth: 0 }}>
                    <Flex align="center" justify="between" gap="2">
                      <Text
                        size="2"
                        weight={conv.unreadCount > 0 ? "medium" : "regular"}
                        truncate
                        style={{ color: "var(--gray-12)" }}
                      >
                        {displayLabel(conv.peer)}
                      </Text>
                      <Text
                        size="1"
                        color="gray"
                        style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums" }}
                      >
                        {formatTime(conv.lastMessageAt)}
                      </Text>
                    </Flex>
                    <Flex align="center" justify="between" gap="2">
                      <Text
                        size="1"
                        truncate
                        style={{
                          color: typing ? "var(--jade-11)" : "var(--gray-10)",
                          fontStyle: typing ? "italic" : "normal",
                        }}
                      >
                        {typing ? "typing..." : lastMessagePreview(conv.lastMessage)}
                      </Text>
                      {conv.unreadCount > 0 && (
                        <Badge
                          color="jade"
                          variant="solid"
                          radius="full"
                          size="1"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {conv.unreadCount}
                        </Badge>
                      )}
                    </Flex>
                  </Flex>
                </button>
              );
            })
          )}
        </Box>
      </Flex>

      {/* Right Pane: Active Conversation */}
      <Flex
        direction="column"
        style={{
          flex: 1,
          minWidth: 0,
          backgroundColor: "var(--gray-1)",
        }}
        className={!selectedId ? "hidden md:flex" : "flex"}
      >
        {!selectedConversation ? (
          <Flex
            direction="column"
            align="center"
            justify="center"
            gap="3"
            style={{ flex: 1, padding: "24px", textAlign: "center" }}
          >
            <MessageSquarePlus size={36} style={{ color: "var(--gray-8)" }} />
            <Heading as="h2" size="4" weight="medium">
              Select a conversation
            </Heading>
            <Text size="2" color="gray">
              Pick an existing chat or start a new 1-on-1 message.
            </Text>
            <Button
              color="jade"
              variant="soft"
              onClick={() => setNewChatOpen(true)}
              style={{ cursor: "pointer" }}
            >
              <MessageSquarePlus size={15} />
              <span>Start New Chat</span>
            </Button>
          </Flex>
        ) : (
          <>
            {/* Conversation Header */}
            <Flex
              align="center"
              gap="3"
              px="4"
              style={{
                height: "64px",
                backgroundColor: "var(--color-surface)",
                borderBottom: "1px solid var(--gray-a3)",
                flexShrink: 0,
              }}
            >
              <Box display={{ initial: "block", md: "none" }}>
                <IconButton
                  variant="ghost"
                  color="gray"
                  size="2"
                  onClick={() => setSelectedId(null)}
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </IconButton>
              </Box>
              <Avatar
                size="3"
                radius="full"
                color="jade"
                variant="soft"
                fallback={initialsOf(selectedConversation.peer)}
              />
              <Flex direction="column" style={{ minWidth: 0, flex: 1 }}>
                <Text size="3" weight="medium" truncate>
                  {displayLabel(selectedConversation.peer)}
                </Text>
                <Text
                  size="1"
                  style={{
                    color: isPeerTyping ? "var(--jade-11)" : "var(--gray-10)",
                  }}
                >
                  {isPeerTyping ? "typing..." : `@${selectedConversation.peer.username}`}
                </Text>
              </Flex>
              <ChatHintsButton />
            </Flex>

            {/* Message Stream */}
            <Box
              p="4"
              style={{
                flex: 1,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {hasMore && (
                <Flex justify="center" mb="2">
                  <Button
                    size="1"
                    variant="soft"
                    color="gray"
                    disabled={loadingOlder}
                    onClick={() => void loadOlderMessages()}
                    style={{ cursor: "pointer" }}
                  >
                    {loadingOlder ? "Loading..." : "Load earlier messages"}
                  </Button>
                </Flex>
              )}

              {loadingMessages ? (
                <Flex align="center" justify="center" style={{ flex: 1 }}>
                  <Loader2
                    size={20}
                    className="animate-spin"
                    style={{ color: "var(--jade-11)" }}
                  />
                </Flex>
              ) : messages.length === 0 ? (
                <Flex align="center" justify="center" style={{ flex: 1 }}>
                  <Text size="2" color="gray">
                    Say hello to {displayLabel(selectedConversation.peer)}.
                  </Text>
                </Flex>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderId === currentUserId;
                  const isRead =
                    mine &&
                    Boolean(peerLastReadAt) &&
                    new Date(peerLastReadAt!).getTime() >=
                      new Date(msg.createdAt).getTime();

                  return (
                    <ChatMessageBubble
                      key={msg.id}
                      message={msg}
                      mine={mine}
                      isRead={isRead}
                      senderLabel={
                        mine ? "You" : displayLabel(selectedConversation.peer)
                      }
                      canReply={canSend}
                      onReply={setReplyingTo}
                      onPreviewImage={setPreviewImage}
                    />
                  );
                })
              )}

              {/* Animated Typing Indicator Bubble */}
              {isPeerTyping && (
                <Flex justify="start" aria-live="polite">
                  <Flex
                    align="center"
                    gap="1"
                    style={{
                      padding: "10px 14px",
                      borderRadius: "14px 14px 14px 4px",
                      backgroundColor: "var(--color-surface)",
                      border: "1px solid var(--gray-a4)",
                    }}
                    aria-label={`${displayLabel(selectedConversation.peer)} is typing`}
                  >
                    <span className="chat-typing-dot" />
                    <span className="chat-typing-dot" />
                    <span className="chat-typing-dot" />
                  </Flex>
                </Flex>
              )}

              <div ref={messagesEndRef} />
            </Box>

            {sendError && (
              <Box px="4" pt="1" style={{ backgroundColor: "var(--color-surface)" }}>
                <Text size="1" color="red">
                  {sendError}
                </Text>
              </Box>
            )}

            {/* Shared TipTap Composer */}
            {canSend ? (
              <ChatInput
                onSendMessage={handleSendMessage}
                onTypingChange={(isTyping) => {
                  if (selectedId) void sendTypingPing(selectedId, isTyping);
                }}
                replyingTo={replyingTo}
                onCancelReply={() => setReplyingTo(null)}
                mentionCandidates={[selectedConversation.peer]}
              />
            ) : (
              <Box
                p="3"
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderTop: "1px solid var(--gray-a3)",
                }}
              >
                <Text size="2" color="gray">
                  You have read-only access to chat.
                </Text>
              </Box>
            )}
          </>
        )}
      </Flex>

      {/* New Chat Dialog */}
      <AppDialog
        open={newChatOpen}
        onOpenChange={setNewChatOpen}
        title="New Direct Chat"
        description="Pick a colleague to start a 1-on-1 chat."
        maxWidth="380px"
        footer={null}
      >
        <Flex direction="column" gap="2">
          <TextField.Root
            placeholder="Search by name or username..."
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            size="2"
            autoFocus
          >
            <TextField.Slot>
              <Search size={14} />
            </TextField.Slot>
          </TextField.Root>

          <Box style={{ maxHeight: "260px", overflowY: "auto" }}>
            {loadingUsers ? (
              <Flex justify="center" p="3">
                <Loader2 size={16} className="animate-spin" />
              </Flex>
            ) : availableUsers.length === 0 ? (
              <Text
                size="2"
                color="gray"
                align="center"
                as="div"
                style={{ padding: "12px" }}
              >
                No users found.
              </Text>
            ) : (
              availableUsers.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => void handleStartChatWithUser(user.id)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "8px",
                    border: "none",
                    borderRadius: "8px",
                    background: "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <Avatar
                    size="2"
                    radius="full"
                    color="jade"
                    variant="soft"
                    fallback={initialsOf(user)}
                  />
                  <Flex direction="column" style={{ minWidth: 0 }}>
                    <Text size="2" weight="medium" truncate>
                      {displayLabel(user)}
                    </Text>
                    <Text size="1" color="gray" truncate>
                      @{user.username}
                    </Text>
                  </Flex>
                </button>
              ))
            )}
          </Box>
        </Flex>
      </AppDialog>

      {/* Image Preview Dialog */}
      <AppDialog
        open={Boolean(previewImage)}
        onOpenChange={(open) => {
          if (!open) setPreviewImage(null);
        }}
        title={previewImage?.fileName ?? "Image Preview"}
        maxWidth="600px"
        footer={
          previewImage ? (
            <Flex gap="2" align="center">
              <Button asChild size="2" variant="soft" color="jade">
                <a href={previewImage.url} download={previewImage.fileName}>
                  <Download size={14} />
                  <span>Download</span>
                </a>
              </Button>
              <Button
                size="2"
                variant="soft"
                color="gray"
                onClick={() => setPreviewImage(null)}
                style={{ cursor: "pointer" }}
              >
                Close
              </Button>
            </Flex>
          ) : null
        }
      >
        {previewImage && (
          <Flex justify="center" align="center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage.url}
              alt={previewImage.fileName}
              style={{
                maxWidth: "100%",
                maxHeight: "55vh",
                objectFit: "contain",
                borderRadius: "8px",
                display: "block",
              }}
            />
          </Flex>
        )}
      </AppDialog>
    </Flex>
  );
}
