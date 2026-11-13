"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play, Image as ImageIcon } from "lucide-react";
import { NodeQuickAddPopover } from "./NodeQuickAddPopover";
import type { CustomFlowNode } from "../../../types";

export const StartNode = memo(function StartNode({
  id,
  data,
  selected,
}: NodeProps<CustomFlowNode>) {
  return (
    <div
      className={`relative min-w-[160px] rounded-xl bg-white border-2 transition-all p-3 shadow-sm select-none ${
        selected
          ? "border-emerald-600 ring-2 ring-emerald-500/20 shadow-md"
          : "border-emerald-500 hover:border-emerald-600"
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
          <Play size={14} className="fill-emerald-800" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-neutral-900 tracking-tight truncate">
            {data.title || "Start"}
          </div>
          <div className="text-[10px] text-neutral-500 leading-tight">
            Entry Point
          </div>
        </div>
        {data.mediaUrl && <ImageIcon size={13} className="text-neutral-400 shrink-0" />}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        id="start_out"
        className="!w-3.5 !h-3.5 !bg-emerald-600 !border-2 !border-white shadow-xs cursor-crosshair hover:scale-125 transition-transform z-10"
      />

      <NodeQuickAddPopover
        sourceNodeId={id}
        sourceHandle="start_out"
        placement="bottom"
      />
    </div>
  );
});

