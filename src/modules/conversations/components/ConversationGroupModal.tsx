"use client";

import { useState } from "react";
import { Box, Button, Callout, Flex, Text, TextField } from "@radix-ui/themes";
import { AlertCircle, Check, FolderPlus, Loader2, Trash2 } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { assignConversationGroupAction } from "../actions";
import {
  CONVERSATION_GROUP_COLORS,
  getGroupColorStyle,
} from "../utils/group-colors";
import type {
  ConversationGroupColor,
  ConversationGroupDTO,
  ConversationGroupStateDTO,
} from "../types";

interface ConversationGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  customerLabel: string;
  groups: ConversationGroupDTO[];
  currentGroupId: string | null;
  onUpdated: (state: ConversationGroupStateDTO) => void;
}

export function ConversationGroupModal({
  open,
  onOpenChange,
  sessionId,
  customerLabel,
  groups,
  currentGroupId,
  onUpdated,
}: ConversationGroupModalProps) {
  const [mode, setMode] = useState<"existing" | "create">(
    groups.length > 0 ? "existing" : "create"
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    currentGroupId || groups[0]?.id || ""
  );
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<ConversationGroupColor>("emerald");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (open !== prevOpen || sessionId !== prevSessionId) {
    setPrevOpen(open);
    setPrevSessionId(sessionId);
    if (open) {
      setMode(groups.length > 0 ? "existing" : "create");
      setSelectedGroupId(currentGroupId || groups[0]?.id || "");
      setNewName("");
      setNewColor("emerald");
      setErrorMessage(null);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const payload =
        mode === "existing"
          ? { sessionId, mode: "existing" as const, groupId: selectedGroupId }
          : {
              sessionId,
              mode: "create" as const,
              name: newName.trim(),
              color: newColor,
            };

      const res = await assignConversationGroupAction(payload);
      if (res.success && res.data) {
        onUpdated(res.data);
        onOpenChange(false);
      } else {
        setErrorMessage(res.message || "Failed to update group.");
      }
    } catch {
      setErrorMessage("Unexpected error while updating group.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await assignConversationGroupAction({
        sessionId,
        mode: "remove",
      });
      if (res.success && res.data) {
        onUpdated(res.data);
        onOpenChange(false);
      } else {
        setErrorMessage(res.message || "Failed to remove from group.");
      }
    } catch {
      setErrorMessage("Unexpected error while removing from group.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit =
    mode === "existing"
      ? Boolean(selectedGroupId)
      : newName.trim().length > 0;

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <FolderPlus size={18} style={{ color: "var(--jade-11)" }} />
          <span>Add Conversation to Group</span>
        </Flex>
      }
      description={`Organize "${customerLabel}" into a personal color-coded group.`}
      maxWidth="460px"
      footer={
        <Flex justify="between" align="center" width="100%" gap="2">
          {currentGroupId ? (
            <Button
              type="button"
              variant="soft"
              color="red"
              size="2"
              disabled={isSubmitting}
              onClick={handleRemove}
              style={{ cursor: "pointer" }}
            >
              <Trash2 size={14} />
              <span>Remove</span>
            </Button>
          ) : (
            <span />
          )}

          <Flex gap="2" align="center">
            <Button
              type="button"
              variant="soft"
              color="gray"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              style={{ cursor: "pointer" }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="conversation-group-form"
              color="jade"
              disabled={isSubmitting || !canSubmit}
              style={{ cursor: "pointer" }}
            >
              {isSubmitting ? (
                <Flex align="center" gap="2">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Saving...</span>
                </Flex>
              ) : (
                <Flex align="center" gap="1">
                  <Check size={14} />
                  <span>{mode === "create" ? "Create & Add" : "Add to Group"}</span>
                </Flex>
              )}
            </Button>
          </Flex>
        </Flex>
      }
    >
      <form id="conversation-group-form" onSubmit={handleSubmit}>
        <Flex direction="column" gap="4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text size="1">{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          {/* Mode Toggle */}
          <div
            role="tablist"
            style={{
              display: "flex",
              padding: "3px",
              borderRadius: "var(--radius-3)",
              backgroundColor: "var(--gray-a3)",
              border: "1px solid var(--gray-a4)",
              gap: "4px",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "existing"}
              disabled={groups.length === 0}
              onClick={() => setMode("existing")}
              style={{
                flex: 1,
                height: "30px",
                borderRadius: "calc(var(--radius-3) - 2px)",
                border: mode === "existing" ? "1px solid var(--gray-a5)" : "1px solid transparent",
                backgroundColor: mode === "existing" ? "var(--color-surface)" : "transparent",
                color: groups.length === 0 ? "var(--gray-8)" : mode === "existing" ? "var(--gray-12)" : "var(--gray-11)",
                fontSize: "12px",
                fontWeight: mode === "existing" ? 600 : 500,
                cursor: groups.length === 0 ? "not-allowed" : "pointer",
              }}
            >
              Existing Group ({groups.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "create"}
              onClick={() => setMode("create")}
              style={{
                flex: 1,
                height: "30px",
                borderRadius: "calc(var(--radius-3) - 2px)",
                border: mode === "create" ? "1px solid var(--gray-a5)" : "1px solid transparent",
                backgroundColor: mode === "create" ? "var(--color-surface)" : "transparent",
                color: mode === "create" ? "var(--gray-12)" : "var(--gray-11)",
                fontSize: "12px",
                fontWeight: mode === "create" ? 600 : 500,
                cursor: "pointer",
              }}
            >
              Create & Add
            </button>
          </div>

          {mode === "existing" ? (
            <Flex direction="column" gap="2" style={{ maxHeight: "240px", overflowY: "auto" }}>
              {groups.map((g) => {
                const c = getGroupColorStyle(g.color);
                const isSelected = selectedGroupId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGroupId(g.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: "8px",
                      border: isSelected
                        ? `1.5px solid ${c.borderAccent}`
                        : "1px solid var(--gray-a4)",
                      backgroundColor: isSelected ? c.rowBg : "var(--color-surface)",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <Flex align="center" gap="2">
                      <span
                        style={{
                          width: "10px",
                          height: "10px",
                          borderRadius: "9999px",
                          backgroundColor: c.swatch,
                          flexShrink: 0,
                        }}
                      />
                      <Text size="2" weight={isSelected ? "bold" : "medium"}>
                        {g.name}
                      </Text>
                    </Flex>
                    <Text size="1" color="gray" className="tabular-nums">
                      {g.count} chat{g.count === 1 ? "" : "s"}
                    </Text>
                  </button>
                );
              })}
            </Flex>
          ) : (
            <Flex direction="column" gap="3">
              <Flex direction="column" gap="1">
                <Text as="label" htmlFor="new-group-name" size="2" weight="medium">
                  Group Name
                </Text>
                <TextField.Root
                  id="new-group-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. VIP, Follow-Up Besok, Komplain Berat"
                  maxLength={60}
                  disabled={isSubmitting}
                  autoFocus
                />
              </Flex>

              <Box>
                <Text size="2" weight="medium" mb="2" as="div">
                  Group Color
                </Text>
                <Flex wrap="wrap" gap="2">
                  {CONVERSATION_GROUP_COLORS.map((c) => {
                    const isPicked = newColor === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setNewColor(c.key)}
                        title={c.label}
                        aria-label={c.label}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "5px 10px",
                          borderRadius: "9999px",
                          border: isPicked
                            ? `1.5px solid ${c.borderAccent}`
                            : "1px solid var(--gray-a4)",
                          backgroundColor: isPicked ? c.pillBg : "var(--color-surface)",
                          color: isPicked ? c.pillText : "var(--gray-11)",
                          fontSize: "12px",
                          fontWeight: isPicked ? 600 : 500,
                          cursor: "pointer",
                        }}
                      >
                        <span
                          style={{
                            width: "9px",
                            height: "9px",
                            borderRadius: "9999px",
                            backgroundColor: c.swatch,
                          }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </Flex>
              </Box>
            </Flex>
          )}
        </Flex>
      </form>
    </AppDialog>
  );
}
