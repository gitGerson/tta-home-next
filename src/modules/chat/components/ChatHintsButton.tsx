"use client";

import { Flex, IconButton, Popover, Text } from "@radix-ui/themes";
import { Info } from "lucide-react";

const HINTS = [
  { key: "Enter", label: "Send message" },
  { key: "Shift + Enter", label: "New line" },
  { key: "Select text", label: "Format menu (B, I, U, link)" },
  { key: "@", label: "Mention user" },
  { key: "Ctrl + V", label: "Paste screenshot" },
  { key: "Files", label: "Up to 5 files, max 10 MB each" },
];

export function ChatHintsButton() {
  return (
    <Popover.Root>
      <Popover.Trigger>
        <IconButton
          variant="ghost"
          color="gray"
          size="2"
          title="Chat shortcuts & tips"
          aria-label="Chat shortcuts and tips"
          style={{
            cursor: "pointer",
            width: "32px",
            height: "32px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Info size={16} />
        </IconButton>
      </Popover.Trigger>
      <Popover.Content side="bottom" align="end" width="260px">
        <Flex direction="column" gap="2">
          <Text size="2" weight="medium">
            Chat Tips &amp; Shortcuts
          </Text>
          <Flex direction="column" gap="1">
            {HINTS.map((hint) => (
              <Flex key={hint.key} align="center" justify="between" gap="3">
                <Text
                  size="1"
                  style={{
                    fontWeight: 600,
                    color: "var(--jade-11)",
                    whiteSpace: "nowrap",
                    backgroundColor: "var(--jade-a3)",
                    padding: "1px 6px",
                    borderRadius: "4px",
                  }}
                >
                  {hint.key}
                </Text>
                <Text size="1" color="gray" align="right">
                  {hint.label}
                </Text>
              </Flex>
            ))}
          </Flex>
        </Flex>
      </Popover.Content>
    </Popover.Root>
  );
}
