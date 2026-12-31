"use client";

import { Box, Flex, IconButton, Text } from "@radix-ui/themes";
import { Check, CheckCheck, CornerUpLeft, Download, FileText } from "lucide-react";
import type { ChatAttachmentDTO, ChatMessageDTO, ChatReplyDTO } from "../types";
import {
  formatChatFileSize,
  sanitizeChatHtml,
  stripChatHtml,
} from "../utils/chat-html";

interface ChatMessageBubbleProps {
  message: ChatMessageDTO;
  mine: boolean;
  isRead: boolean;
  senderLabel: string;
  canReply: boolean;
  compact?: boolean;
  onReply: (reply: ChatReplyDTO) => void;
  onPreviewImage: (attachment: ChatAttachmentDTO) => void;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ChatMessageBubble({
  message,
  mine,
  isRead,
  senderLabel,
  canReply,
  compact = false,
  onReply,
  onPreviewImage,
}: ChatMessageBubbleProps) {
  const handleReplyClick = () => {
    const snippet =
      stripChatHtml(message.content, 90) ||
      (message.attachments[0]?.fileName
        ? `Attachment: ${message.attachments[0].fileName}`
        : "Message");
    onReply({
      id: message.id,
      senderId: message.senderId,
      authorName: senderLabel,
      snippet,
    });
  };

  const sanitized = message.content ? sanitizeChatHtml(message.content) : "";

  return (
    <Flex
      justify={mine ? "end" : "start"}
      align="end"
      gap="1"
      className="group"
      style={{ width: "100%" }}
    >
      {mine && canReply && (
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          onClick={handleReplyClick}
          title="Reply"
          aria-label="Reply to message"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          style={{ cursor: "pointer", marginBottom: "4px" }}
        >
          <CornerUpLeft size={13} />
        </IconButton>
      )}

      <Box
        className={mine ? "chat-msg-mine" : ""}
        style={{
          maxWidth: compact ? "85%" : "75%",
          padding: compact ? "8px 11px" : "10px 12px",
          borderRadius: mine ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
          backgroundColor: mine ? "var(--jade-3)" : "var(--color-surface)",
          color: "var(--gray-12)",
          border: mine ? "1px solid var(--jade-6)" : "1px solid var(--gray-a4)",
          wordBreak: "break-word",
        }}
      >
        {/* Quoted Reply Preview */}
        {message.replyTo && (
          <Box
            mb="2"
            px="2"
            py="1"
            style={{
              borderRadius: "8px",
              borderLeft: mine
                ? "3px solid var(--jade-9)"
                : "3px solid var(--gray-a6)",
              backgroundColor: mine ? "var(--jade-a3)" : "var(--gray-a2)",
            }}
          >
            <Text
              size="1"
              weight="medium"
              as="div"
              style={{
                fontSize: "11px",
                color: mine ? "var(--jade-11)" : "var(--gray-12)",
              }}
            >
              {message.replyTo.authorName}
            </Text>
            <Text
              size="1"
              as="div"
              truncate
              style={{
                fontSize: "11.5px",
                color: "var(--gray-11)",
                maxWidth: compact ? "220px" : "340px",
              }}
            >
              {message.replyTo.snippet}
            </Text>
          </Box>
        )}

        {/* Attachments */}
        {message.attachments.length > 0 && (
          <Flex direction="column" gap="2" mb={sanitized ? "2" : "1"}>
            {message.attachments.map((att) =>
              att.isImage ? (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onPreviewImage(att)}
                  style={{
                    border: "none",
                    padding: 0,
                    background: "transparent",
                    cursor: "pointer",
                    borderRadius: "8px",
                    overflow: "hidden",
                    display: "block",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.fileName}
                    style={{
                      maxWidth: compact ? "220px" : "260px",
                      maxHeight: compact ? "180px" : "220px",
                      width: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                </button>
              ) : (
                <a
                  key={att.id}
                  href={att.url}
                  download={att.fileName}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: compact ? "6px 8px" : "8px 10px",
                    borderRadius: "8px",
                    backgroundColor: mine ? "var(--jade-a3)" : "var(--gray-a2)",
                    color: "var(--gray-12)",
                    textDecoration: "none",
                  }}
                >
                  <FileText size={compact ? 14 : 16} style={{ flexShrink: 0 }} />
                  <Box style={{ minWidth: 0, flex: 1 }}>
                    <Text size={compact ? "1" : "2"} truncate as="div">
                      {att.fileName}
                    </Text>
                    <Text
                      size="1"
                      as="div"
                      style={{ opacity: 0.8, fontSize: compact ? "10px" : "11px" }}
                    >
                      {formatChatFileSize(att.size)}
                    </Text>
                  </Box>
                  <Download size={13} style={{ flexShrink: 0 }} />
                </a>
              )
            )}
          </Flex>
        )}

        {/* Sanitized Rich-Text Body */}
        {sanitized && (
          <div
            className="chat-rich-content"
            style={{ fontSize: "14px", lineHeight: 1.45 }}
            dangerouslySetInnerHTML={{ __html: sanitized }}
          />
        )}

        {/* Timestamp + Read Receipt */}
        <Flex align="center" justify="end" gap="1" mt="1">
          <Text
            size="1"
            style={{
              fontSize: compact ? "10px" : "11px",
              fontVariantNumeric: "tabular-nums",
              color: mine ? "var(--jade-11)" : "var(--gray-10)",
            }}
          >
            {formatTime(message.createdAt)}
          </Text>
          {mine &&
            (isRead ? (
              <CheckCheck
                size={compact ? 12 : 13}
                aria-label="Read"
                style={{ color: "var(--jade-11)" }}
              />
            ) : (
              <Check
                size={compact ? 12 : 13}
                aria-label="Sent"
                style={{ color: "var(--jade-10)" }}
              />
            ))}
        </Flex>
      </Box>

      {!mine && canReply && (
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          onClick={handleReplyClick}
          title="Reply"
          aria-label="Reply to message"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
          style={{ cursor: "pointer", marginBottom: "4px" }}
        >
          <CornerUpLeft size={13} />
        </IconButton>
      )}
    </Flex>
  );
}
