"use client";

import { memo, useEffect } from "react";
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { ListFilter, Image as ImageIcon, UserCheck, CheckCircle2 } from "lucide-react";
import { NodeQuickAddPopover } from "./NodeQuickAddPopover";
import { stripHtmlToText } from "../../../utils/rich-text";
import type { CustomFlowNode } from "../../../types";

export const ListNode = memo(function ListNode({
  id,
  data,
  selected,
}: NodeProps<CustomFlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals();
  const items = data.listItems || [];
  const itemOrderKey = items.map((i) => i.id).join(",");

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, itemOrderKey, updateNodeInternals]);
  const isAssign = data.action === "ASSIGN";
  const isResolve = data.action === "RESOLVE";
  const isTerminal = isResolve || isAssign;

  return (
    <div
      className={`relative w-72 rounded-xl bg-white border transition-all shadow-xs select-none overflow-visible ${
        selected
          ? "border-emerald-600 ring-2 ring-emerald-500/20 shadow-md"
          : "border-neutral-200 hover:border-neutral-300"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3.5 !h-3.5 !bg-neutral-500 !border-2 !border-white shadow-xs cursor-crosshair hover:scale-125 transition-transform z-10"
      />

      {/* Header */}
      <div className="flex items-center justify-between p-2.5 bg-purple-50/70 border-b border-purple-100/70 rounded-t-xl">
        <div className="flex items-center gap-1.5 min-w-0">
          <ListFilter size={14} className="text-purple-700 shrink-0" />
          <span className="text-xs font-semibold text-neutral-800 truncate">
            {data.title || "List Menu"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {data.mediaUrl && <ImageIcon size={13} className="text-neutral-400 shrink-0" />}
          <span className="text-[10px] font-mono font-bold text-purple-700 bg-purple-100/80 px-1.5 py-0.5 rounded">
            {items.length}/10
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">
          {stripHtmlToText(data.text) || <span className="text-neutral-400 italic">Select from list below...</span>}
        </p>

        {/* List items with right handles and quick add */}
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="relative flex items-center justify-between px-2.5 py-1.5 bg-neutral-50 hover:bg-neutral-100 rounded-lg border border-neutral-200/80 text-xs text-neutral-700 transition-colors"
            >
              <div className="truncate pr-2">
                <span className="font-semibold text-neutral-900 mr-1.5">{idx + 1}.</span>
                <span>{item.label}</span>
              </div>

              {!isTerminal && (
                <>
                  <Handle
                    type="source"
                    position={Position.Right}
                    id={item.id}
                    className="!w-3 !h-3 !bg-purple-600 !border-2 !border-white shadow-xs !-right-3 cursor-crosshair hover:scale-125 transition-transform z-10"
                  />

                  <NodeQuickAddPopover
                    sourceNodeId={id}
                    sourceHandle={item.id}
                    placement="right"
                    indexOffset={idx}
                    compact
                  />
                </>
              )}
            </div>
          ))}
          {items.length === 0 && (
            <div className="text-[11px] text-neutral-400 italic p-2 border border-dashed rounded text-center">
              No list options added
            </div>
          )}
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
    </div>
  );
});

