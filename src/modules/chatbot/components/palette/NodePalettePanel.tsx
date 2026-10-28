"use client";

import { Box, Flex, Text, Button, Badge, Separator } from "@radix-ui/themes";
import {
  Plus,
  MessageSquareText,
  MousePointerClick,
  ListFilter,
  FileText,
  GitBranch,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
} from "lucide-react";
import type { FlowNodeType, FlowStatusType, GraphValidationResult } from "../../types";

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
  onAddNode: (type: FlowNodeType) => void;
  validation: GraphValidationResult;
  onSelectNodeById: (nodeId: string) => void;
}

const PALETTE_ITEMS: {
  type: FlowNodeType;
  title: string;
  description: string;
  icon: typeof MessageSquareText;
  color: "emerald" | "blue" | "purple" | "amber";
}[] = [
  {
    type: "text",
    title: "Text Message",
    description: "Welcome or info message with variables",
    icon: MessageSquareText,
    color: "emerald",
  },
  {
    type: "button",
    title: "Button Options",
    description: "Prompt with 1 to 3 quick replies",
    icon: MousePointerClick,
    color: "blue",
  },
  {
    type: "list",
    title: "List Menu",
    description: "Rich menu with 1 to 10 choices",
    icon: ListFilter,
    color: "purple",
  },
  {
    type: "form",
    title: "Intake Form",
    description: "Prompts customer with custom form",
    icon: FileText,
    color: "amber",
  },
];

export function NodePalettePanel({
  flows,
  activeFlowId,
  onSelectFlow,
  onCreateFlow,
  onAddNode,
  validation,
  onSelectNodeById,
}: NodePalettePanelProps) {
  return (
    <div className="h-full flex flex-col bg-white border-r border-neutral-200/80 select-none overflow-hidden">
      {/* Header & Flow Switcher */}
      <div className="p-3.5 border-b border-neutral-200/80 bg-neutral-50/70 space-y-2.5">
        <Flex justify="between" align="center">
          <span className="text-xs font-bold text-neutral-800 uppercase tracking-wide">
            Chatbot Flows
          </span>
          <Button
            size="1"
            variant="soft"
            color="jade"
            className="cursor-pointer text-[11px] h-6 px-2"
            onClick={onCreateFlow}
          >
            <Plus size={11} className="mr-1" /> New Flow
          </Button>
        </Flex>

        {/* Flows list */}
        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
          {flows.map((f) => {
            const isSelected = f.id === activeFlowId;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFlow(f.id)}
                className={`w-full text-left p-2 rounded-lg border text-xs transition-all cursor-pointer ${
                  isSelected
                    ? "bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-500/20 shadow-2xs"
                    : "bg-white border-neutral-200/80 hover:bg-neutral-50"
                }`}
              >
                <div className="flex items-center justify-between">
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
                <div className="text-[10px] text-neutral-400 mt-0.5">
                  v{f.version}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Node Palette List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
            Node Library
          </span>
          <span className="text-[10px] text-neutral-400">Click to add</span>
        </div>

        <div className="space-y-2">
          {PALETTE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => onAddNode(item.type)}
                className="w-full text-left p-2.5 bg-white hover:bg-neutral-50 rounded-xl border border-neutral-200/80 hover:border-neutral-300 transition-all cursor-pointer group shadow-2xs hover:shadow-xs"
              >
                <div className="flex items-center gap-2 mb-1">
                  <div
                    className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                      item.color === "emerald"
                        ? "bg-emerald-100 text-emerald-800"
                        : item.color === "blue"
                        ? "bg-blue-100 text-blue-800"
                        : item.color === "purple"
                        ? "bg-purple-100 text-purple-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    <Icon size={13} />
                  </div>
                  <span className="text-xs font-semibold text-neutral-900 group-hover:text-emerald-700 transition-colors">
                    {item.title}
                  </span>
                </div>
                <p className="text-[10px] text-neutral-500 leading-tight pl-8">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Validation Status Box */}
        <div className="pt-2 border-t border-neutral-100">
          <div className="flex items-center gap-1.5 mb-1.5">
            {validation.isValid ? (
              <CheckCircle2 size={13} className="text-green-600" />
            ) : (
              <AlertTriangle size={13} className="text-red-600" />
            )}
            <span className="text-[11px] font-bold text-neutral-700">
              Graph Integrity
            </span>
          </div>

          {validation.isValid && validation.warnings.length === 0 ? (
            <div className="p-2 rounded-lg bg-green-50 border border-green-200 text-[11px] text-green-800 font-medium">
              ✓ Ready to publish (no dead-ends or orphans)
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
    </div>
  );
}

