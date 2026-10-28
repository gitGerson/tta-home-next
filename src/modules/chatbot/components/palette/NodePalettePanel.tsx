"use client";

import { Flex, Button, Badge, IconButton, Tooltip } from "@radix-ui/themes";
import { Plus, CheckCircle2, AlertTriangle, Workflow, PanelLeftClose } from "lucide-react";
import type { FlowStatusType, GraphValidationResult } from "../../types";

interface NodePalettePanelProps {
  flows: Array<{
    id: string;
    name: string;
    status: FlowStatusType;
    version: number;
    isActive: boolean;
  }>;
  activeFlowId: string;
  onSelectFlow: (id: string) => void;
  onCreateFlow: () => void;
  validation: GraphValidationResult;
  onSelectNodeById: (nodeId: string) => void;
  isEditing?: boolean;
  onCollapse?: () => void;
}

export function NodePalettePanel({
  flows,
  activeFlowId,
  onSelectFlow,
  onCreateFlow,
  validation,
  onSelectNodeById,
  isEditing = false,
  onCollapse,
}: NodePalettePanelProps) {
  return (
    <div className="h-full flex flex-col bg-white border-r border-neutral-200/80 select-none overflow-hidden">
      {/* Header & Flow Switcher */}
      <div className="p-3.5 border-b border-neutral-200/80 bg-neutral-50/70 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Workflow size={14} className="text-emerald-700" />
          <span className="text-xs font-bold text-neutral-800 uppercase tracking-wide">
            Conversations
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Tooltip content="New Conversation">
            <IconButton
              size="1"
              variant="soft"
              color="jade"
              className="cursor-pointer"
              onClick={onCreateFlow}
              aria-label="New Conversation"
            >
              <Plus size={13} />
            </IconButton>
          </Tooltip>
          {onCollapse && (
            <Tooltip content="Collapse Left Panel">
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                className="cursor-pointer text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60"
                onClick={onCollapse}
                aria-label="Collapse Left Panel"
              >
                <PanelLeftClose size={14} />
              </IconButton>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Flows list (takes main scrollable height) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider px-1 mb-1">
          Available Conversations ({flows.length})
        </div>

        {flows.map((f) => {
          const isSelected = f.id === activeFlowId;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => onSelectFlow(f.id)}
              className={`w-full text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer ${
                isSelected
                  ? "bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-500/20 shadow-2xs"
                  : "bg-white border-neutral-200/80 hover:bg-neutral-50"
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="font-semibold text-neutral-900 truncate">
                  {f.name}
                </span>
                <Badge
                  size="1"
                  color={f.isActive ? "green" : f.status === "PUBLISHED" ? "blue" : "gray"}
                  variant="soft"
                >
                  {f.isActive ? "Active Live" : f.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-[10px] text-neutral-500">
                <span className="font-mono">v{f.version}</span>
                {isSelected && (
                  <span className={isEditing ? "text-amber-700 font-medium" : "text-neutral-500 font-medium"}>
                    {isEditing ? "Editing" : "Viewing"}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Validation Status Box at bottom */}
      <div className="p-3 border-t border-neutral-200/80 bg-neutral-50/50">
        <div className="flex items-center gap-1.5 mb-2">
          {validation.isValid ? (
            <CheckCircle2 size={13} className="text-green-600 shrink-0" />
          ) : (
            <AlertTriangle size={13} className="text-red-600 shrink-0" />
          )}
          <span className="text-[11px] font-bold text-neutral-700">
            Graph Integrity
          </span>
        </div>

        {validation.isValid && validation.warnings.length === 0 ? (
          <div className="p-2 rounded-lg bg-green-50 border border-green-200 text-[11px] text-green-800 font-medium">
            ✓ Graph valid & ready to release
          </div>
        ) : (
          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
            {validation.errors.map((err, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => err.nodeId && onSelectNodeById(err.nodeId)}
                className="w-full text-left p-1.5 bg-red-50 hover:bg-red-100/80 rounded border border-red-200 text-[10px] text-red-800 leading-tight block transition-colors cursor-pointer"
              >
                ✕ {err.message}
              </button>
            ))}
            {validation.warnings.map((warn, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => warn.nodeId && onSelectNodeById(warn.nodeId)}
                className="w-full text-left p-1.5 bg-amber-50 hover:bg-amber-100/80 rounded border border-amber-200 text-[10px] text-amber-800 leading-tight block transition-colors cursor-pointer"
              >
                ⚠ {warn.message}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
