"use client";

import { Box, Flex, Text, Badge } from "@radix-ui/themes";
import { Clock, Bot } from "lucide-react";
import type { MessageDTO } from "../types";

interface ChatMessageItemProps {
  message: MessageDTO;
  customerName: string;
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "U";
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function ChatMessageItem({ message, customerName }: ChatMessageItemProps) {
  if (message.senderType === "SYSTEM") {
    return (
      <Flex justify="center" my="2">
        <Box
          px="3"
          py="1"
          style={{
            borderRadius: "9999px",
            backgroundColor: "var(--gray-a3)",
            border: "1px solid var(--gray-a4)",
          }}
        >
          <Text size="1" color="gray" style={{ fontVariantNumeric: "tabular-nums" }}>
            {message.content} • {formatMessageTime(message.createdAt)}
          </Text>
        </Box>
      </Flex>
    );
  }

  const isAgent = message.senderType === "AGENT";
  const isBot = message.senderType === "BOT";
  const authorDisplay = isAgent
    ? message.senderName || "Agent"
    : isBot
      ? "Tong Tji Bot"
      : customerName;

  return (
    <Flex
      direction="column"
      align={isAgent ? "end" : "start"}
      mb="3"
      style={{ width: "100%" }}
    >
      <Box
        px="3"
        py="2"
        style={{
          maxWidth: "78%",
          borderRadius: "12px",
          borderTopRightRadius: isAgent ? "4px" : "12px",
          borderTopLeftRadius: !isAgent ? "4px" : "12px",
          backgroundColor: isAgent ? "var(--jade-a2)" : "var(--color-surface)",
          border: isAgent
            ? "1px solid var(--jade-a5)"
            : "1px solid var(--gray-a4)",
          opacity: message.pending ? 0.72 : 1,
        }}
      >
        {/* Author Header */}
        <Flex align="center" gap="2" mb="1">
          <div
            style={{
              width: "24px",
              height: "24px",
              borderRadius: "9999px",
              backgroundColor: isAgent
                ? "var(--jade-9)"
                : isBot
                  ? "var(--blue-a3)"
                  : "var(--gray-a3)",
              color: isAgent
                ? "#ffffff"
                : isBot
                  ? "var(--blue-11)"
                  : "var(--gray-12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "10px",
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {isBot ? <Bot size={13} /> : getInitials(authorDisplay)}
          </div>

          <Flex direction="column" style={{ minWidth: 0 }}>
            <Flex align="center" gap="2">
              <Text size="1" weight="bold">
                {authorDisplay}
              </Text>
              {isAgent && (
                <Badge size="1" color="jade" variant="soft">
                  Agent
                </Badge>
              )}
              {isBot && (
                <Badge size="1" color="blue" variant="soft">
                  Bot
                </Badge>
              )}
            </Flex>
            <Flex align="center" gap="1">
              <Text
                size="1"
                color="gray"
                style={{ fontSize: "10px", fontVariantNumeric: "tabular-nums" }}
              >
                {formatMessageTime(message.createdAt)}
              </Text>
              {message.pending && (
                <Flex align="center" gap="1">
                  <Clock size={10} className="animate-spin" style={{ color: "var(--jade-11)" }} />
                  <Text size="1" style={{ fontSize: "10px", color: "var(--jade-11)" }}>
                    Sending...
                  </Text>
                </Flex>
              )}
            </Flex>
          </Flex>
        </Flex>

        {/* Message Body */}
        <Box
          pt="1"
          style={{
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          <Text size="2">{message.content}</Text>
        </Box>
      </Box>
    </Flex>
  );
}

