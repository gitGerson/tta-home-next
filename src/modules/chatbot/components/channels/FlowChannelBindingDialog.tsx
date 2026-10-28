"use client";

import { useState, useEffect, useCallback } from "react";
import { Flex, Text, Button, Badge, Checkbox, Callout, ScrollArea } from "@radix-ui/themes";
import { AlertCircle, Loader2, Link2, ShieldCheck, ArrowRightLeft } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  getChatbotWhitelistedChannelsAction,
  updateChatbotFlowChannelsAction,
} from "../../actions";
import type { ChannelWithBindingItem } from "../../types";

interface FlowChannelBindingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowId: string;
  flowName: string;
  boundChannelIds: string[];
  onChannelsUpdated: (newChannelIds: string[]) => void;
}

export function FlowChannelBindingDialog({
  open,
  onOpenChange,
  flowId,
  flowName,
  boundChannelIds,
  onChannelsUpdated,
}: FlowChannelBindingDialogProps) {
  const [channels, setChannels] = useState<ChannelWithBindingItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(boundChannelIds);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Confirmation state for reassignment
  const [isConfirmReassignOpen, setIsConfirmReassignOpen] = useState(false);
  const [reassignConflicts, setReassignConflicts] = useState<ChannelWithBindingItem[]>([]);

  // Sync state on open
  useEffect(() => {
    if (open) {
      setSelectedIds(boundChannelIds);
      setErrorMessage(null);
      setIsConfirmReassignOpen(false);
      setReassignConflicts([]);
    }
  }, [open, boundChannelIds]);

  const loadChannels = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getChatbotWhitelistedChannelsAction();
      if (res.success && res.data) {
        setChannels(res.data);
      } else {
        setErrorMessage(res.message || "Failed to load WhatsApp channels.");
      }
    } catch {
      setErrorMessage("An unexpected error occurred while loading channels.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadChannels();
    }
  }, [open, loadChannels]);

  const handleToggleChannel = (channelId: string) => {
    setSelectedIds((prev) =>
      prev.includes(channelId)
        ? prev.filter((id) => id !== channelId)
        : [...prev, channelId]
    );
  };

  const handleSelectAll = () => {
    setSelectedIds(channels.map((c) => c.channelId));
  };

  const handleClearAll = () => {
    setSelectedIds([]);
  };

  const executeSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const res = await updateChatbotFlowChannelsAction({
        flowId,
        channelIds: selectedIds,
      });

      if (res.success && res.data) {
        onChannelsUpdated(res.data.channelIds);
        setIsConfirmReassignOpen(false);
        onOpenChange(false);
      } else {
        setErrorMessage(res.message || "Failed to bind channels.");
      }
    } catch {
      setErrorMessage("Failed to update channel binding.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = () => {
    // Check if any newly checked channel is currently bound to another flow
    const conflicts = channels.filter(
      (c) =>
        selectedIds.includes(c.channelId) &&
        c.boundToFlow &&
        c.boundToFlow.flowId !== flowId
    );

    if (conflicts.length > 0) {
      setReassignConflicts(conflicts);
      setIsConfirmReassignOpen(true);
      return;
    }

    void executeSave();
  };

  return (
    <>
      <AppDialog
        open={open}
        onOpenChange={onOpenChange}
        title={
          <Flex align="center" gap="2">
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Link2 size={15} />
            </div>
            <div>
              <div className="text-sm font-bold text-neutral-900 leading-tight">
                Bind WhatsApp Channels
              </div>
              <div className="text-[11px] text-neutral-500 truncate max-w-sm">
                Assign conversation to specific WhatsApp integration channels
              </div>
            </div>
          </Flex>
        }
        maxWidth="540px"
        footer={
          <Flex justify="between" align="center" className="w-full">
            <div className="text-xs text-neutral-500 font-medium">
              {selectedIds.length === 0 ? (
                <span className="text-amber-600 font-semibold">Unbound (Universal fallback)</span>
              ) : (
                <span>{selectedIds.length} channel(s) selected</span>
              )}
            </div>

            <Flex gap="2">
              <Button
                type="button"
                variant="soft"
                color="gray"
                onClick={() => onOpenChange(false)}
                disabled={isSaving}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                color="jade"
                onClick={handleSaveClick}
                disabled={isSaving}
                className="cursor-pointer font-semibold"
              >
                {isSaving ? "Saving..." : "Save Binding"}
              </Button>
            </Flex>
          </Flex>
        }
      >
        <div className="space-y-4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text>{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-neutral-800 truncate">{flowName}</span>
              <Badge size="1" color={selectedIds.length > 0 ? "jade" : "amber"} variant="soft">
                {selectedIds.length === 0 ? "Universal Fallback" : `${selectedIds.length} Bound`}
              </Badge>
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              Select one or more whitelisted WhatsApp channels to bind exclusively with this conversational journey.
              Each channel connects customers directly to this conversation.
            </p>
          </div>

          {/* Quick selection bar */}
          <Flex justify="between" align="center">
            <Text size="1" weight="medium" className="text-neutral-600">
              Available Whitelisted Channels ({channels.length})
            </Text>
            <Flex gap="2">
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={channels.length === 0}
                className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-50"
              >
                Select All
              </button>
              <span className="text-neutral-300">•</span>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={selectedIds.length === 0}
                className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer disabled:opacity-50"
              >
                Clear All
              </button>
            </Flex>
          </Flex>

          {/* Channels list */}
          {isLoading ? (
            <div className="p-8 text-center text-xs text-neutral-400 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-emerald-600" />
              <span>Loading whitelisted channels...</span>
            </div>
          ) : channels.length === 0 ? (
            <div className="p-6 text-center bg-neutral-50 rounded-xl border border-dashed border-neutral-200 space-y-1">
              <ShieldCheck size={24} className="mx-auto text-neutral-400" />
              <div className="text-xs font-semibold text-neutral-700">No channels configured</div>
              <div className="text-[11px] text-neutral-400 max-w-xs mx-auto">
                Please configure WhatsApp Channel Integration IDs with aliases in Settings &gt; Webhook first.
              </div>
            </div>
          ) : (
            <ScrollArea type="auto" style={{ maxHeight: "280px" }}>
              <div className="space-y-2 pr-1">
                {channels.map((ch) => {
                  const isChecked = selectedIds.includes(ch.channelId);
                  const isBoundToAnotherFlow =
                    ch.boundToFlow && ch.boundToFlow.flowId !== flowId;
                  const isBoundToThisFlow =
                    ch.boundToFlow && ch.boundToFlow.flowId === flowId;

                  return (
                    <div
                      key={ch.channelId}
                      onClick={() => handleToggleChannel(ch.channelId)}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                        isChecked
                          ? isBoundToAnotherFlow
                            ? "bg-amber-50/70 border-amber-300 ring-1 ring-amber-400/20"
                            : "bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-400/20"
                          : "bg-white border-neutral-200 hover:border-neutral-300"
                      }`}
                    >
                      <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          size="1"
                          checked={isChecked}
                          onCheckedChange={() => handleToggleChannel(ch.channelId)}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-neutral-900 truncate">
                            {ch.alias}
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isBoundToAnotherFlow && (
                              <Badge
                                size="1"
                                color={isChecked ? "amber" : "gray"}
                                variant="surface"
                                className="text-[10px] flex items-center gap-1"
                              >
                                {isChecked && <ArrowRightLeft size={10} className="text-amber-700" />}
                                <span>Bound to &quot;{ch.boundToFlow!.flowName}&quot;</span>
                              </Badge>
                            )}

                            {isBoundToThisFlow && !isBoundToAnotherFlow && (
                              <Badge size="1" color="jade" variant="soft" className="text-[10px]">
                                Current Conversation
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="text-[11px] font-mono text-neutral-500 truncate" title={ch.channelId}>
                          {ch.channelId}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </div>
      </AppDialog>

      {/* Reassignment Confirmation Dialog */}
      <ConfirmDialog
        open={isConfirmReassignOpen}
        onOpenChange={setIsConfirmReassignOpen}
        title="Confirm Channel Reassignment"
        description={`The following WhatsApp channel(s) are currently bound to other conversations:
${reassignConflicts.map((c) => `• ${c.alias} (${c.channelId}) → currently bound to "${c.boundToFlow?.flowName}"`).join("\n")}

Reassigning will detach them from their previous conversations and bind them exclusively to "${flowName}". Do you wish to proceed?`}
        confirmLabel="Reassign & Save"
        cancelLabel="Cancel"
        color="jade"
        busy={isSaving}
        onConfirm={executeSave}
      />
    </>
  );
}
