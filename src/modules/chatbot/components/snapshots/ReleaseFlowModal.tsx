"use client";

import { useState } from "react";
import { Flex, Text, Button, TextArea, Callout, Badge } from "@radix-ui/themes";
import { Send, CheckCircle2, AlertTriangle } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import type { GraphValidationResult } from "../../types";

interface ReleaseFlowModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flowName: string;
  version: number;
  validation: GraphValidationResult;
  isReleasing: boolean;
  onConfirmRelease: (notes: string) => Promise<void>;
}

export function ReleaseFlowModal({
  open,
  onOpenChange,
  flowName,
  version,
  validation,
  isReleasing,
  onConfirmRelease,
}: ReleaseFlowModalProps) {
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.isValid) return;
    await onConfirmRelease(notes.trim());
    setNotes("");
    onOpenChange(false);
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Send size={15} />
          </div>
          <div>
            <div className="text-sm font-bold text-neutral-900 leading-tight">
              Release Conversation to Production
            </div>
            <div className="text-[11px] text-neutral-500">
              Publish as active customer web-chat conversation
            </div>
          </div>
        </Flex>
      }
      maxWidth="500px"
      footer={null}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Flow details banner */}
        <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-neutral-800 truncate">{flowName}</span>
            <Badge size="1" color="jade" variant="surface" className="font-mono font-bold">
              Release v{version}
            </Badge>
          </div>
          <p className="text-[11px] text-neutral-500">
            Releasing will take an immutable snapshot for rollback and set this conversation as the live chatbot for incoming WhatsApp/Web customers.
          </p>
        </div>

        {/* Validation check */}
        {validation.isValid ? (
          <Callout.Root color="green" size="1">
            <Callout.Icon>
              <CheckCircle2 size={14} />
            </Callout.Icon>
            <Callout.Text>
              Graph integrity verified: Entry point connected and all branches reachable.
            </Callout.Text>
          </Callout.Root>
        ) : (
          <Callout.Root color="red" size="1">
            <Callout.Icon>
              <AlertTriangle size={14} />
            </Callout.Icon>
            <Callout.Text>
              {validation.errors[0]?.message || "Graph validation failed. Please fix before release."}
            </Callout.Text>
          </Callout.Root>
        )}

        {/* Release notes */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-neutral-700">
            Release Notes / Changelog <span className="text-neutral-400 font-normal">(optional)</span>
          </label>
          <TextArea
            placeholder="e.g. Added complaint intake form, restructured F&B category branch"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="text-xs font-sans"
          />
        </div>

        {/* Actions */}
        <Flex justify="end" gap="2" pt="2">
          <Button
            type="button"
            variant="soft"
            color="gray"
            className="cursor-pointer font-medium"
            onClick={() => onOpenChange(false)}
            disabled={isReleasing}
          >
            Cancel
          </Button>

          <Button
            type="submit"
            color="jade"
            className="cursor-pointer font-semibold"
            disabled={isReleasing || !validation.isValid}
          >
            <Send size={13} className="mr-1.5" />
            {isReleasing ? "Releasing..." : `Confirm Release v${version}`}
          </Button>
        </Flex>
      </form>
    </AppDialog>
  );
}

