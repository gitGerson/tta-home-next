"use client";

import { useState, useRef, useEffect } from "react";
import {
  Plus,
  MessageSquareText,
  MousePointerClick,
  ListOrdered,
  FileText,
  X,
  Repeat,
} from "lucide-react";
import { useChatbotFlow } from "../ChatbotFlowContext";
import { ReuseBotResponseDialog } from "../dialogs/ReuseBotResponseDialog";
import type { FlowNodeType } from "../../../types";

interface NodeQuickAddPopoverProps {
  sourceNodeId: string;
  sourceHandle?: string;
  placement?: "bottom" | "right";
  indexOffset?: number;
  compact?: boolean;
}

export function NodeQuickAddPopover({
  sourceNodeId,
  sourceHandle,
  placement = "bottom",
  indexOffset = 0,
  compact = false,
}: NodeQuickAddPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isReuseModalOpen, setIsReuseModalOpen] = useState(false);
  const { addConnectedChildNode, isHandleConnected, isEditing, availableBotResponses } = useChatbotFlow();
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectType = (type: FlowNodeType) => {
    addConnectedChildNode(sourceNodeId, sourceHandle, type, placement, indexOffset);
    setIsOpen(false);
  };

  const handleConfirmReuse = (targetNodeId: string) => {
    const target = availableBotResponses?.find((n) => n.id === targetNodeId);
    const targetTitle = target?.title || targetNodeId;
    addConnectedChildNode(
      sourceNodeId,
      sourceHandle,
      "reuse",
      placement,
      indexOffset,
      {
        reuseTargetNodeId: targetNodeId,
        reuseTargetTitle: targetTitle,
        title: `Reuse: ${targetTitle}`,
      }
    );
  };

  // If this handle/node is already linked to a destination or not in edit mode, do not show + button
  const isLinked = isHandleConnected(sourceNodeId, sourceHandle);

  // Never show + button if already linked or not currently in edit mode
  if (isLinked || !isEditing) {
    if (isReuseModalOpen) {
      return (
        <ReuseBotResponseDialog
          open={isReuseModalOpen}
          onOpenChange={setIsReuseModalOpen}
          availableNodes={availableBotResponses || []}
          onConfirm={handleConfirmReuse}
        />
      );
    }
    return null;
  }

  const isBottom = placement === "bottom";

  return (
    <div
      ref={popoverRef}
      className={`nodrag nopan select-none flex items-center ${
        isOpen ? "z-50" : "z-20"
      } ${
        isBottom
          ? "flex-col absolute top-[calc(100%+8px)] left-1/2 -translate-x-1/2"
          : "flex-row absolute left-[calc(100%+20px)] top-1/2 -translate-y-1/2"
      }`}
    >
      {/* Visual connector stem to separate handle dot from quick-add button */}
      {isBottom ? (
        <div className="w-0.5 h-2 bg-emerald-500/40 -mt-1 mb-1 pointer-events-none" />
      ) : (
        <div className="w-2 h-0.5 bg-blue-500/40 -ml-1 mr-1 pointer-events-none" />
      )}

      {/* Trigger Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        title="Add connected node"
        aria-label="Add connected node"
        className={`rounded-full flex items-center justify-center cursor-pointer transition-all duration-150 ${
          compact
            ? "w-4 h-4 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs hover:scale-110"
            : "w-5 h-5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm hover:scale-115 active:scale-95 border-2 border-white ring-1 ring-emerald-500/30"
        } ${isOpen ? "ring-2 ring-emerald-600 scale-110 bg-emerald-700" : ""}`}
      >
        <Plus size={compact ? 10 : 12} className="stroke-[3]" />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div
          className={`absolute z-50 w-52 bg-white rounded-xl shadow-xl border border-neutral-200/90 p-1.5 animate-in fade-in-0 zoom-in-95 duration-100 ${
            isBottom
              ? "top-full mt-2 left-1/2 -translate-x-1/2"
              : "left-full ml-2.5 top-1/2 -translate-y-1/2"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-2 py-1 mb-1 border-b border-neutral-100">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Add Next Step
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-neutral-400 hover:text-neutral-600 p-0.5 rounded cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>

          <div className="space-y-0.5">
            {/* Text Message */}
            <button
              type="button"
              onClick={() => handleSelectType("text")}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-emerald-50 hover:text-emerald-900 transition-colors cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <MessageSquareText size={13} />
              </div>
              <div className="min-w-0">
                <div className="leading-tight font-semibold">Text Message</div>
                <div className="text-[10px] text-neutral-400 leading-tight">Bot message & media</div>
              </div>
            </button>

            {/* Buttons */}
            <button
              type="button"
              onClick={() => handleSelectType("button")}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-blue-50 hover:text-blue-900 transition-colors cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                <MousePointerClick size={13} />
              </div>
              <div className="min-w-0">
                <div className="leading-tight font-semibold">Buttons</div>
                <div className="text-[10px] text-neutral-400 leading-tight">Up to 3 quick choices</div>
              </div>
            </button>

            {/* List Menu */}
            <button
              type="button"
              onClick={() => handleSelectType("list")}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-indigo-50 hover:text-indigo-900 transition-colors cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                <ListOrdered size={13} />
              </div>
              <div className="min-w-0">
                <div className="leading-tight font-semibold">List Menu</div>
                <div className="text-[10px] text-neutral-400 leading-tight">1–10 selectable options</div>
              </div>
            </button>

            {/* Form */}
            <button
              type="button"
              onClick={() => handleSelectType("form")}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-amber-50 hover:text-amber-900 transition-colors cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                <FileText size={13} />
              </div>
              <div className="min-w-0">
                <div className="leading-tight font-semibold">Form Link</div>
                <div className="text-[10px] text-neutral-400 leading-tight">Trigger intake/complaint</div>
              </div>
            </button>

            {/* Reuse Bot Response */}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsReuseModalOpen(true);
              }}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs font-medium text-neutral-800 hover:bg-blue-50 hover:text-blue-900 transition-colors cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                <Repeat size={13} />
              </div>
              <div className="min-w-0">
                <div className="leading-tight font-semibold">Reuse Bot Response</div>
                <div className="text-[10px] text-neutral-400 leading-tight">Jump to existing response</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Reuse Bot Response Modal Dialog */}
      <ReuseBotResponseDialog
        open={isReuseModalOpen}
        onOpenChange={setIsReuseModalOpen}
        availableNodes={availableBotResponses || []}
        onConfirm={handleConfirmReuse}
      />
    </div>
  );
}

