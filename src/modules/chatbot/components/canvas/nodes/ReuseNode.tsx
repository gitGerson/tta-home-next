"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Repeat, ArrowRight, CornerDownRight, Image as ImageIcon } from "lucide-react";
import type { CustomFlowNode } from "../../../types";

export const ReuseNode = memo(function ReuseNode({
  data,
  selected,
}: NodeProps<CustomFlowNode>) {
  const targetTitle = data.reuseTargetTitle || data.reuseTargetNodeId || "Select a bot response...";

  return (
    <div
      className={`relative w-64 rounded-xl bg-white border transition-all shadow-xs select-none overflow-visible ${
        selected
          ? "border-blue-600 ring-2 ring-blue-500/20 shadow-md"
          : "border-neutral-200 hover:border-neutral-300"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3.5 !h-3.5 !bg-blue-600 !border-2 !border-white shadow-xs cursor-crosshair hover:scale-125 transition-transform z-10"
      />

      {/* Header */}
      <div className="flex items-center justify-between p-2.5 bg-blue-50/70 border-b border-blue-100/70 rounded-t-xl">
        <div className="flex items-center gap-1.5 min-w-0">
          <Repeat size={14} className="text-blue-700 shrink-0" />
          <span className="text-xs font-semibold text-neutral-800 truncate">
            {data.title || "Reuse Bot Response"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {data.mediaUrl && <ImageIcon size={13} className="text-neutral-400 shrink-0" />}
          <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-100/80 px-1.5 py-0.5 rounded">
            Reuse
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        <div className="p-2.5 bg-blue-50/50 rounded-lg border border-blue-200/60 text-xs">
          <div className="flex items-center gap-1.5 text-blue-900 font-semibold text-[11px] mb-1">
            <CornerDownRight size={13} className="text-blue-700 shrink-0" />
            <span className="truncate">Jumps to Bot Response:</span>
          </div>
          <p className="text-[11px] font-medium text-blue-800 bg-white px-2 py-1 rounded border border-blue-100 truncate shadow-2xs">
            {targetTitle}
          </p>
        </div>

        <p className="text-[10px] text-neutral-400 italic leading-tight">
          Adds this existing response and its following steps to the conversation.
        </p>
      </div>

      {/* Note: Reuse node acts as an internal flow jump/redirect. It has no outgoing handle because the following flow continues from the targeted node. */}
    </div>
  );
});

