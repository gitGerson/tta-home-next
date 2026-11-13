"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { FileText, Image as ImageIcon, UserCheck, CheckCircle2 } from "lucide-react";
import { NodeQuickAddPopover } from "./NodeQuickAddPopover";
import { stripHtmlToText } from "../../../utils/rich-text";
import type { CustomFlowNode } from "../../../types";

export const FormNode = memo(function FormNode({
  id,
  data,
  selected,
}: NodeProps<CustomFlowNode>) {
  const isAssign = data.action === "ASSIGN";
  const isResolve = data.action === "RESOLVE";
  const isTerminal = isResolve || isAssign;

  return (
    <div
      className={`relative w-64 rounded-xl bg-white border transition-all shadow-xs select-none overflow-visible ${
        selected
          ? "border-emerald-600 ring-2 ring-emerald-500/20 shadow-md"
          : "border-neutral-200 hover:border-neutral-300"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-3.5 !h-3.5 !bg-neutral-500 !border-2 !border-white shadow-xs cursor-crosshair hover:scale-125 transition-transform z-10"
      />

      {/* Header */}
      <div className="flex items-center justify-between p-2.5 bg-amber-50/70 border-b border-amber-100/70 rounded-t-xl">
        <div className="flex items-center gap-1.5 min-w-0">
          <FileText size={14} className="text-amber-700 shrink-0" />
          <span className="text-xs font-semibold text-neutral-800 truncate">
            {data.title || "Custom Form Prompt"}
          </span>
        </div>
        {data.mediaUrl && <ImageIcon size={13} className="text-neutral-400 shrink-0" />}
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">
          {stripHtmlToText(data.text) || "Please fill in the following form:"}
        </p>

        <div className="p-2 bg-amber-50/60 rounded-lg border border-amber-200/60 text-xs">
          <span className="text-[11px] font-medium text-amber-900 block truncate">
            📝 {data.formTemplateTitle || "Select Form Template..."}
          </span>
        </div>

        {/* Action badge if configured */}
        {isAssign && (
          <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/80">
            <UserCheck size={11} className="shrink-0" />
            <span>Handover: {data.specialization || "Agent"}</span>
          </div>
        )}

        {isResolve && (
          <div className="flex items-center gap-1 text-[10px] font-semibold text-green-800 bg-green-50 px-2 py-0.5 rounded border border-green-200/80">
            <CheckCircle2 size={11} className="shrink-0" />
            <span>Resolve Conversation</span>
          </div>
        )}
      </div>

      {!isTerminal && (
        <>
          <Handle
            type="source"
            position={Position.Bottom}
            className="!w-3.5 !h-3.5 !bg-amber-600 !border-2 !border-white shadow-xs cursor-crosshair hover:scale-125 transition-transform z-10"
          />

          <NodeQuickAddPopover
            sourceNodeId={id}
            placement="bottom"
          />
        </>
      )}
    </div>
  );
});

