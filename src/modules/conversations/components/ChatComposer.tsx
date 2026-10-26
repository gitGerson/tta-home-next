"use client";

import { useState, type KeyboardEvent } from "react";
import { Box, Flex, Text, TextArea, Button } from "@radix-ui/themes";
import { SendHorizontal, Loader2, Lock } from "lucide-react";

interface ChatComposerProps {
  onSendMessage: (content: string) => Promise<void>;
  disabled?: boolean;
  disabledReason?: string;
}

export function ChatComposer({
  onSendMessage,
  disabled = false,
  disabledReason,
}: ChatComposerProps) {
  const [content, setContent] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async () => {
    const trimmed = content.trim();
    if (!trimmed || isSending || disabled) return;

    setIsSending(true);
    setContent("");
    try {
      await onSendMessage(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  if (disabled) {
    return (
      <Box
        px="4"
        py="3"
        style={{
          borderTop: "1px solid var(--gray-a4)",
          backgroundColor: "var(--gray-a2)",
        }}
      >
        <Flex align="center" justify="center" gap="2">
          <Lock size={14} style={{ color: "var(--gray-9)" }} />
          <Text size="2" color="gray">
            {disabledReason || "This conversation has been resolved and is closed for new replies."}
          </Text>
        </Flex>
      </Box>
    );
  }

  return (
    <Box
      px="4"
      py="3"
      style={{
        borderTop: "1px solid var(--gray-a4)",
        backgroundColor: "var(--color-surface)",
      }}
    >
      <Flex direction="column" gap="2">
        <Flex gap="3" align="end">
          <Box style={{ flex: 1 }}>
            <TextArea
              aria-label="Reply message"
              rows={2}
              placeholder="Type a reply... (Press Enter to send, Shift+Enter for new line)"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              style={{ resize: "none" }}
            />
          </Box>
          <Button
            size="2"
            variant="solid"
            onClick={() => void handleSubmit()}
            disabled={!content.trim() || isSending}
            style={{ height: "38px" }}
          >
            {isSending ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <SendHorizontal size={15} />
            )}
            <span>Send</span>
          </Button>
        </Flex>
      </Flex>
    </Box>
  );
}

