"use client";

import { useState, useEffect, useCallback } from "react";
import { Flex, Text, Button, Badge, ScrollArea, IconButton } from "@radix-ui/themes";
import { X, History, RotateCcw, Clock, User, CheckCircle2, AlertCircle, Layers } from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { listChatbotFlowSnapshotsAction, rollbackChatbotFlowAction } from "../../actions";
import type { ChatbotFlowSnapshotDTO, ChatbotFlowDTO } from "../../types";

interface FlowSnapshotsDrawerProps {
  open: boolean;
  onClose: () => void;
  flowId: string;
  currentActiveVersion: number;
  onRollbackComplete: (restoredFlow: ChatbotFlowDTO) => void;
}

export function FlowSnapshotsDrawer({
  open,
  onClose,
  flowId,
  currentActiveVersion,
  onRollbackComplete,
}: FlowSnapshotsDrawerProps) {
  const [snapshots, setSnapshots] = useState<ChatbotFlowSnapshotDTO[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmRollbackSnapshot, setConfirmRollbackSnapshot] = useState<ChatbotFlowSnapshotDTO | null>(null);
  const [isRollingBack, setIsRollingBack] = useState(false);

  const fetchSnapshots = useCallback(async () => {
    if (!flowId) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await listChatbotFlowSnapshotsAction(flowId);
      if (res.success && res.data) {
        setSnapshots(res.data);
      } else {
        setErrorMessage(res.message || "Failed to load release snapshots.");
      }
    } catch {
      setErrorMessage("An unexpected error occurred while loading snapshots.");
    } finally {
      setIsLoading(false);
    }
  }, [flowId]);

  useEffect(() => {
    if (open) {
      void fetchSnapshots();
    }
  }, [open, fetchSnapshots]);

  const handleExecuteRollback = async () => {
    if (!confirmRollbackSnapshot) return;
    setIsRollingBack(true);
    try {
      const res = await rollbackChatbotFlowAction({
        flowId,
        snapshotId: confirmRollbackSnapshot.id,
      });

      if (res.success && res.data) {
        onRollbackComplete(res.data);
        setConfirmRollbackSnapshot(null);
        onClose();
      } else {
        setErrorMessage(res.message || "Failed to rollback to selected snapshot.");
      }
    } catch {
      setErrorMessage("Failed to rollback conversation snapshot.");
    } finally {
      setIsRollingBack(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-y-0 right-0 w-84 sm:w-96 bg-white shadow-2xl z-50 border-l border-neutral-200 flex flex-col animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-3.5 border-b border-neutral-200 bg-neutral-50/80 flex items-center justify-between">
          <Flex align="center" gap="2">
            <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <History size={15} />
            </div>
            <div>
              <div className="text-xs font-bold text-neutral-900 leading-tight">
                Conversation Snapshots & History
              </div>
              <div className="text-[10px] text-neutral-500">
                Immutable snapshots saved upon every release
              </div>
            </div>
          </Flex>

          <IconButton
            variant="ghost"
            color="gray"
            size="1"
            className="cursor-pointer"
            onClick={onClose}
          >
            <X size={15} />
          </IconButton>
        </div>

        {/* Content */}
        <ScrollArea type="auto" className="flex-1 p-3.5">
          {errorMessage && (
            <div className="p-2.5 mb-3 bg-red-50 text-red-800 rounded-lg text-xs border border-red-200 flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isLoading ? (
            <div className="p-6 text-center text-xs text-neutral-400">
              Loading release history...
            </div>
          ) : snapshots.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Clock size={28} className="mx-auto text-neutral-300" />
              <div className="text-xs font-semibold text-neutral-700">No releases yet</div>
              <div className="text-[11px] text-neutral-400">
                When you click &quot;Release Conversation&quot;, an immutable snapshot will be created here for instant rollback.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {snapshots.map((snap) => {
                const nodeCount = snap.graphData?.nodes?.length || 0;
                const edgeCount = snap.graphData?.edges?.length || 0;
                const isCurrentActive = snap.version === currentActiveVersion;

                return (
                  <div
                    key={snap.id}
                    className={`p-3 rounded-xl border transition-all text-xs space-y-2.5 ${
                      isCurrentActive
                        ? "bg-emerald-50/50 border-emerald-300 shadow-2xs"
                        : "bg-white border-neutral-200 hover:border-neutral-300"
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <Flex align="center" gap="1.5">
                        <Badge size="1" color="jade" variant="surface" className="font-mono font-bold">
                          v{snap.version}
                        </Badge>
                        {isCurrentActive && (
                          <Badge size="1" color="green" variant="soft">
                            Active Live
                          </Badge>
                        )}
                      </Flex>

                      <div className="flex items-center gap-1 text-[10px] text-neutral-400">
                        <Clock size={11} />
                        <span>
                          {new Date(snap.createdAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Notes */}
                    <p className="text-xs text-neutral-700 leading-relaxed font-sans">
                      {snap.notes || <span className="text-neutral-400 italic">No release notes provided</span>}
                    </p>

                    {/* Footer info & Rollback */}
                    <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <Layers size={11} className="text-neutral-400" />
                          <span>{nodeCount} nodes, {edgeCount} edges</span>
                        </span>
                        {snap.releasedByName && (
                          <span className="flex items-center gap-1">
                            <User size={11} className="text-neutral-400" />
                            <span>{snap.releasedByName}</span>
                          </span>
                        )}
                      </div>

                      <Button
                        size="1"
                        variant="soft"
                        color="amber"
                        className="cursor-pointer font-medium text-[11px] h-6 px-2"
                        onClick={() => setConfirmRollbackSnapshot(snap)}
                      >
                        <RotateCcw size={11} className="mr-1" />
                        Rollback
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Confirmation Dialog for Rollback */}
      <ConfirmDialog
        open={Boolean(confirmRollbackSnapshot)}
        onOpenChange={(open) => !open && setConfirmRollbackSnapshot(null)}
        title={
          confirmRollbackSnapshot
            ? `Rollback to Version ${confirmRollbackSnapshot.version}?`
            : "Confirm Rollback"
        }
        description={`This will restore the conversation graph directly from Snapshot v${confirmRollbackSnapshot?.version} (${confirmRollbackSnapshot?.graphData?.nodes?.length || 0} nodes). Any current canvas state will be replaced.`}
        confirmLabel="Yes, Rollback Conversation"
        cancelLabel="Cancel"
        color="amber"
        busy={isRollingBack}
        onConfirm={handleExecuteRollback}
      />
    </>
  );
}
