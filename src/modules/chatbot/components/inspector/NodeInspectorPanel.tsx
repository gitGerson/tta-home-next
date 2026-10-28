"use client";

import { Box, Flex, Text, TextField, TextArea, Button, Select, Badge, IconButton } from "@radix-ui/themes";
import {
  X,
  Trash2,
  Plus,
  Play,
  MessageSquareText,
  MousePointerClick,
  ListFilter,
  FileText,
  UserCheck,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import type { CustomFlowNode, FlowButtonOption, FlowListOption, FlowNodeAction, FlowSpecialization } from "../../types";

interface NodeInspectorPanelProps {
  selectedNode: CustomFlowNode | null;
  onUpdateNodeData: (nodeId: string, updates: Partial<CustomFlowNode["data"]>) => void;
  onDeleteNode: (nodeId: string) => void;
  onClose: () => void;
  formTemplates?: Array<{ id: string; title: string }>;
}

export function NodeInspectorPanel({
  selectedNode,
  onUpdateNodeData,
  onDeleteNode,
  onClose,
  formTemplates = [],
}: NodeInspectorPanelProps) {
  if (!selectedNode) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-neutral-400 bg-white">
        <Sparkles size={28} className="text-neutral-300 mb-2" />
        <span className="text-xs font-semibold text-neutral-700">No Node Selected</span>
        <p className="text-[11px] text-neutral-400 mt-1 max-w-[200px] leading-relaxed">
          Click any node on the canvas to configure its messages, choices, and handover actions.
        </p>
      </div>
    );
  }

  const { id, type, data } = selectedNode;
  const isStart = type === "start";

  const handleInsertVariable = (varName: string) => {
    const current = data.text || "";
    onUpdateNodeData(id, { text: `${current} {{${varName}}}` });
  };

  const handleAddButton = () => {
    const current = data.buttons || [];
    if (current.length >= 3) return;
    const newBtn: FlowButtonOption = {
      id: `btn_${Date.now()}`,
      label: `Option ${current.length + 1}`,
    };
    onUpdateNodeData(id, { buttons: [...current, newBtn] });
  };

  const handleUpdateButton = (btnId: string, label: string) => {
    const current = data.buttons || [];
    onUpdateNodeData(id, {
      buttons: current.map((b) => (b.id === btnId ? { ...b, label } : b)),
    });
  };

  const handleRemoveButton = (btnId: string) => {
    const current = data.buttons || [];
    onUpdateNodeData(id, {
      buttons: current.filter((b) => b.id !== btnId),
    });
  };

  const handleAddListItem = () => {
    const current = data.listItems || [];
    if (current.length >= 10) return;
    const newItem: FlowListOption = {
      id: `opt_${Date.now()}`,
      label: `Menu Item ${current.length + 1}`,
    };
    onUpdateNodeData(id, { listItems: [...current, newItem] });
  };

  const handleUpdateListItem = (optId: string, label: string) => {
    const current = data.listItems || [];
    onUpdateNodeData(id, {
      listItems: current.map((o) => (o.id === optId ? { ...o, label } : o)),
    });
  };

  const handleRemoveListItem = (optId: string) => {
    const current = data.listItems || [];
    onUpdateNodeData(id, {
      listItems: current.filter((o) => o.id !== optId),
    });
  };

  return (
    <div className="h-full flex flex-col bg-white overflow-hidden text-neutral-900">
      {/* Panel Header */}
      <div className="flex items-center justify-between p-3.5 border-b border-neutral-200/80 bg-neutral-50/70">
        <div className="flex items-center gap-2">
          {type === "start" && <Play size={15} className="text-emerald-700" />}
          {type === "text" && <MessageSquareText size={15} className="text-emerald-700" />}
          {type === "button" && <MousePointerClick size={15} className="text-blue-700" />}
          {type === "list" && <ListFilter size={15} className="text-purple-700" />}
          {type === "form" && <FileText size={15} className="text-amber-700" />}
          <span className="text-xs font-bold text-neutral-800 uppercase tracking-wide">
            {type} Node
          </span>
        </div>
        <IconButton size="1" variant="ghost" color="gray" onClick={onClose}>
          <X size={14} />
        </IconButton>
      </div>

      {/* Panel Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Node Title */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-neutral-600">
            Node Label / Identifier
          </label>
          <TextField.Root
            size="1"
            value={data.title || ""}
            onChange={(e) => onUpdateNodeData(id, { title: e.target.value })}
            placeholder="e.g. Greeting Step"
          />
        </div>

        {/* Message Content (for Text, Button, List, Form) */}
        {!isStart && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-600">
                Message Copy
              </label>
              <span className="text-[10px] text-neutral-400">Supports markdown</span>
            </div>
            <TextArea
              size="1"
              rows={4}
              value={data.text || ""}
              onChange={(e) => onUpdateNodeData(id, { text: e.target.value })}
              placeholder="Type customer reply message here..."
            />

            {/* Variable insertion chips */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <span className="text-[10px] text-neutral-400 font-medium">Insert:</span>
              <button
                type="button"
                onClick={() => handleInsertVariable("customer_name")}
                className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 rounded px-1.5 py-0.5 hover:bg-emerald-100 cursor-pointer"
              >
                + Name
              </button>
              <button
                type="button"
                onClick={() => handleInsertVariable("phone")}
                className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 rounded px-1.5 py-0.5 hover:bg-emerald-100 cursor-pointer"
              >
                + Phone
              </button>
            </div>
          </div>
        )}

        {/* Optional Media Attachment */}
        {!isStart && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-600">
              Media Attachment URL (Optional)
            </label>
            <TextField.Root
              size="1"
              value={data.mediaUrl || ""}
              onChange={(e) => onUpdateNodeData(id, { mediaUrl: e.target.value || null })}
              placeholder="https://.../banner.png"
            />
          </div>
        )}

        {/* Button Options configuration (for type === "button") */}
        {type === "button" && (
          <div className="space-y-2 pt-2 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-700">
                Quick Reply Buttons (Max 3)
              </label>
              <Button
                size="1"
                variant="soft"
                color="blue"
                disabled={(data.buttons?.length || 0) >= 3}
                onClick={handleAddButton}
                className="cursor-pointer text-[10px] h-6 px-2"
              >
                <Plus size={11} className="mr-1" /> Add Button
              </Button>
            </div>

            <div className="space-y-2">
              {(data.buttons || []).map((btn, idx) => (
                <div key={btn.id} className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-neutral-400 w-3">
                    {idx + 1}.
                  </span>
                  <TextField.Root
                    size="1"
                    className="flex-1"
                    value={btn.label}
                    onChange={(e) => handleUpdateButton(btn.id, e.target.value)}
                    placeholder="Button label"
                  />
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="red"
                    onClick={() => handleRemoveButton(btn.id)}
                  >
                    <Trash2 size={12} />
                  </IconButton>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* List Items configuration (for type === "list") */}
        {type === "list" && (
          <div className="space-y-2 pt-2 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-700">
                Menu Items (1–10)
              </label>
              <Button
                size="1"
                variant="soft"
                color="purple"
                disabled={(data.listItems?.length || 0) >= 10}
                onClick={handleAddListItem}
                className="cursor-pointer text-[10px] h-6 px-2"
              >
                <Plus size={11} className="mr-1" /> Add Option
              </Button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {(data.listItems || []).map((item, idx) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-neutral-400 w-3">
                    {idx + 1}.
                  </span>
                  <TextField.Root
                    size="1"
                    className="flex-1"
                    value={item.label}
                    onChange={(e) => handleUpdateListItem(item.id, e.target.value)}
                    placeholder="Option label"
                  />
                  <IconButton
                    size="1"
                    variant="ghost"
                    color="red"
                    onClick={() => handleRemoveListItem(item.id)}
                  >
                    <Trash2 size={12} />
                  </IconButton>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Form Template selection (for type === "form") */}
        {type === "form" && (
          <div className="space-y-1.5 pt-2 border-t border-neutral-100">
            <label className="text-[11px] font-semibold text-neutral-700">
              Target Form Template
            </label>
            <Select.Root
              size="1"
              value={data.formTemplateId || "NONE"}
              onValueChange={(val) => {
                const found = formTemplates.find((f) => f.id === val);
                onUpdateNodeData(id, {
                  formTemplateId: val === "NONE" ? null : val,
                  formTemplateTitle: found ? found.title : null,
                });
              }}
            >
              <Select.Trigger className="w-full" placeholder="Select intake form..." />
              <Select.Content>
                <Select.Item value="NONE">-- No Form Attached --</Select.Item>
                {formTemplates.map((ft) => (
                  <Select.Item key={ft.id} value={ft.id}>
                    {ft.title}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </div>
        )}

        {/* Terminal Node Action (Assign / Resolve / None) */}
        {!isStart && (
          <div className="space-y-2 pt-3 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-700">
                Node Terminal Action
              </label>
              {data.action === "ASSIGN" && (
                <Badge size="1" color="amber" variant="soft">
                  Agent Handover
                </Badge>
              )}
              {data.action === "RESOLVE" && (
                <Badge size="1" color="green" variant="soft">
                  Auto-Resolve
                </Badge>
              )}
            </div>

            <Select.Root
              size="1"
              value={data.action || "NONE"}
              onValueChange={(val) =>
                onUpdateNodeData(id, { action: val as FlowNodeAction })
              }
            >
              <Select.Trigger className="w-full" />
              <Select.Content>
                <Select.Item value="NONE">None (Continue Bot Flow)</Select.Item>
                <Select.Item value="ASSIGN">Assign (Live Agent Handover)</Select.Item>
                <Select.Item value="RESOLVE">Resolve (End Conversation)</Select.Item>
              </Select.Content>
            </Select.Root>

            {data.action === "ASSIGN" && (
              <div className="p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-lg space-y-1.5">
                <label className="text-[10px] font-semibold text-amber-900 block">
                  Service Specialization Queue
                </label>
                <Select.Root
                  size="1"
                  value={data.specialization || "PRODUK"}
                  onValueChange={(val) =>
                    onUpdateNodeData(id, { specialization: val as FlowSpecialization })
                  }
                >
                  <Select.Trigger className="w-full" />
                  <Select.Content>
                    <Select.Item value="PRODUK">Produk (Retail / Packaged Tea)</Select.Item>
                    <Select.Item value="KULINER">Kuliner (Tea House / F&B Restaurant)</Select.Item>
                  </Select.Content>
                </Select.Root>
                <span className="text-[10px] text-amber-700/90 block leading-tight">
                  Evaluates active agent shifts automatically on handover.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Delete Node action */}
        {!isStart && (
          <div className="pt-4 border-t border-neutral-100">
            <Button
              size="1"
              variant="soft"
              color="red"
              className="w-full cursor-pointer justify-center"
              onClick={() => onDeleteNode(id)}
            >
              <Trash2 size={12} className="mr-1.5" />
              Delete Node
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

