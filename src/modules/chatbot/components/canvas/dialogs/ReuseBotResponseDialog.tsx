"use client";

import { useState, useEffect } from "react";
import { Flex, Text, Button, Select } from "@radix-ui/themes";
import { Info, X, Repeat } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";

export interface BotResponseNodeOption {
  id: string;
  title: string;
  type: string;
  snippet?: string;
}

interface ReuseBotResponseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availableNodes: BotResponseNodeOption[];
  onConfirm: (targetNodeId: string) => void;
}

export function ReuseBotResponseDialog({
  open,
  onOpenChange,
  availableNodes,
  onConfirm,
}: ReuseBotResponseDialogProps) {
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");

  useEffect(() => {
    if (open) {
      setSelectedTargetId(availableNodes.length > 0 ? availableNodes[0].id : "");
    }
  }, [open, availableNodes]);

  const handleConfirm = () => {
    if (!selectedTargetId) return;
    onConfirm(selectedTargetId);
    onOpenChange(false);
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <Repeat size={17} className="text-blue-600 shrink-0" />
          <span className="text-base font-semibold text-neutral-900">
            Reuse bot response
          </span>
        </Flex>
      }
      maxWidth="480px"
      footer={
        <Flex gap="2" justify="end" className="w-full">
          <Button
            type="button"
            variant="ghost"
            color="gray"
            size="2"
            className="cursor-pointer text-xs font-medium"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="solid"
            color="blue"
            size="2"
            disabled={!selectedTargetId}
            className="cursor-pointer text-xs font-semibold px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
            onClick={handleConfirm}
          >
            Reuse
          </Button>
        </Flex>
      }
    >
      <div className="space-y-4 py-1 select-none">
        {/* Info Banner */}
        <div className="flex items-start gap-3 p-3.5 bg-blue-50/70 border border-blue-100 rounded-xl text-xs text-blue-900 leading-relaxed">
          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
            <Info size={13} className="stroke-[2.5]" />
          </div>
          <span className="text-[12px] font-medium text-blue-950">
            Using an existing bot response will also add its following flow to your conversation.
          </span>
        </div>

        {/* Target Bot Response Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1">
            <span>Select bot response</span>
            <span className="text-red-500 font-bold">*</span>
          </label>

          {availableNodes.length === 0 ? (
            <div className="p-3 border border-dashed rounded-lg text-xs text-neutral-400 italic text-center bg-neutral-50">
              No existing bot responses found in this flow yet.
            </div>
          ) : (
            <Select.Root
              size="2"
              value={selectedTargetId}
              onValueChange={setSelectedTargetId}
            >
              <Select.Trigger
                className="w-full !rounded-lg text-xs max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate"
                placeholder="Select a bot response..."
              />
              <Select.Content
                position="popper"
                className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg"
              >
                {availableNodes.map((n) => (
                  <Select.Item key={n.id} value={n.id} className="text-xs py-1.5 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-mono">
                        {n.type}
                      </span>
                      <span className="font-semibold text-neutral-800">{n.title}</span>
                      {n.snippet && (
                        <span className="text-neutral-400 text-[11px] truncate max-w-[200px]">
                          - &ldquo;{n.snippet.slice(0, 30)}&hellip;&rdquo;
                        </span>
                      )}
                    </div>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          )}
        </div>
      </div>
    </AppDialog>
  );
}

