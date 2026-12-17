"use client";

import { useRef, useState } from "react";
import type { Edge } from "@xyflow/react";
import { TextField, Button, Select, Badge, IconButton, Tooltip } from "@radix-ui/themes";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  planNodeTypeSwitch,
  reorderOptions,
  SWITCHABLE_NODE_TYPES,
  type SwitchableNodeType,
} from "../../utils/node-transforms";
import {
  MessageCopyEditor,
  type MessageCopyEditorHandle,
} from "./MessageCopyEditor";
import { stripHtmlToText } from "../../utils/rich-text";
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
  Info,
  Image as ImageIcon,
  Tag,
  Lock,
  Pencil,
  Repeat,
  PanelRightClose,
  Upload,
  Loader2,
  ArrowUp,
  ArrowDown,
  GripVertical,
  ArrowLeftRight,
} from "lucide-react";
import type {
  CustomFlowNode,
  FlowButtonOption,
  FlowListOption,
  FlowNodeAction,
  FlowSpecialization,
} from "../../types";

interface NodeInspectorPanelProps {
  selectedNode: CustomFlowNode | null;
  edges?: Edge[];
  onUpdateNodeData: (nodeId: string, updates: Partial<CustomFlowNode["data"]>) => void;
  onChangeNodeType?: (nodeId: string, targetType: SwitchableNodeType) => void;
  onDeleteNode: (nodeId: string) => void;
  onClose: () => void;
  onCollapse?: () => void;
  formTemplates?: Array<{ id: string; title: string; category?: string }>;
  isEditing?: boolean;
  onEnableEditing?: () => void;
  availableBotResponses?: Array<{ id: string; title: string; type: string; snippet?: string }>;
}

const NODE_META: Record<
  string,
  { label: string; icon: typeof Play; colorBg: string; colorText: string; colorBorder: string }
> = {
  start: {
    label: "Start Node",
    icon: Play,
    colorBg: "bg-emerald-50",
    colorText: "text-emerald-700",
    colorBorder: "border-emerald-200/80",
  },
  text: {
    label: "Text Message",
    icon: MessageSquareText,
    colorBg: "bg-emerald-50",
    colorText: "text-emerald-700",
    colorBorder: "border-emerald-200/80",
  },
  button: {
    label: "Button Prompt",
    icon: MousePointerClick,
    colorBg: "bg-blue-50",
    colorText: "text-blue-700",
    colorBorder: "border-blue-200/80",
  },
  list: {
    label: "List Menu",
    icon: ListFilter,
    colorBg: "bg-purple-50",
    colorText: "text-purple-700",
    colorBorder: "border-purple-200/80",
  },
  form: {
    label: "Custom Form",
    icon: FileText,
    colorBg: "bg-amber-50",
    colorText: "text-amber-700",
    colorBorder: "border-amber-200/80",
  },
  reuse: {
    label: "Reuse Bot Response",
    icon: Repeat,
    colorBg: "bg-blue-50",
    colorText: "text-blue-700",
    colorBorder: "border-blue-200/80",
  },
};

export function NodeInspectorPanel({
  selectedNode,
  edges = [],
  onUpdateNodeData,
  onChangeNodeType,
  onDeleteNode,
  onClose,
  onCollapse,
  formTemplates = [],
  isEditing = false,
  onEnableEditing,
  availableBotResponses = [],
}: NodeInspectorPanelProps) {
  const messageEditorRef = useRef<MessageCopyEditorHandle>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [dragOptionIndex, setDragOptionIndex] = useState<number | null>(null);
  const [pendingSwitchType, setPendingSwitchType] = useState<SwitchableNodeType | null>(null);

  if (!selectedNode) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-neutral-400 bg-white select-none relative">
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="absolute top-3.5 right-3.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 p-1.5 rounded-lg cursor-pointer transition-colors"
            title="Collapse Inspector"
            aria-label="Collapse Inspector"
          >
            <PanelRightClose size={15} />
          </button>
        )}
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 flex items-center justify-center mb-3 text-neutral-400">
          <Sparkles size={22} />
        </div>
        <span className="text-xs font-semibold text-neutral-700">No Node Selected</span>
        <p className="text-[11px] text-neutral-400 mt-1 max-w-[210px] leading-relaxed">
          Pilih salah satu node pada canvas untuk mengonfigurasi pesan, tombol interaksi, dan aksi handover.
        </p>
      </div>
    );
  }

  const { id, type, data } = selectedNode;
  const isStart = type === "start";
  const isReuse = type === "reuse";
  const meta = NODE_META[type] || NODE_META.text;
  const IconComponent = meta.icon;

  const handleInsertVariable = (varName: string) => {
    if (messageEditorRef.current) {
      messageEditorRef.current.insertVariable(varName);
      return;
    }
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

  const handleMoveButton = (fromIdx: number, toIdx: number) => {
    const current = data.buttons || [];
    const next = reorderOptions(current, fromIdx, toIdx);
    if (next !== current) {
      onUpdateNodeData(id, { buttons: next });
    }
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

  const handleMoveListItem = (fromIdx: number, toIdx: number) => {
    const current = data.listItems || [];
    const next = reorderOptions(current, fromIdx, toIdx);
    if (next !== current) {
      onUpdateNodeData(id, { listItems: next });
    }
  };

  const switchPreviewPlan =
    pendingSwitchType && onChangeNodeType
      ? planNodeTypeSwitch(selectedNode, edges, pendingSwitchType)
      : null;

  return (
    <div className="h-full flex flex-col bg-white overflow-hidden text-neutral-900 select-none">
      {/* Panel Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-200/80 bg-neutral-50/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${meta.colorBg} ${meta.colorBorder}`}
          >
            <IconComponent size={14} className={meta.colorText} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-neutral-800 tracking-tight truncate">
              {meta.label}
            </h3>
            <span className="text-[10px] text-neutral-400 font-mono block truncate">
              ID: {id}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {onCollapse && (
            <Tooltip content="Collapse Inspector">
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={onCollapse}
                className="text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-md cursor-pointer transition-colors"
                aria-label="Collapse Inspector"
              >
                <PanelRightClose size={14} />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip content="Deselect Node">
            <IconButton
              size="1"
              variant="ghost"
              color="gray"
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-md cursor-pointer transition-colors"
              aria-label="Deselect Node"
            >
              <X size={15} />
            </IconButton>
          </Tooltip>
        </div>
      </div>

      {/* Panel Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* Read-Only Notice Banner */}
        {!isEditing && (
          <div className="p-3 bg-neutral-100/90 border border-neutral-200/90 rounded-xl flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-neutral-600 min-w-0">
              <Lock size={14} className="shrink-0 text-neutral-500" />
              <div>
                <span className="text-xs font-semibold text-neutral-800 block">Mode Pratinjau</span>
                <span className="text-[10px] text-neutral-500 block">Klik tombol untuk mengedit percakapan</span>
              </div>
            </div>
            {onEnableEditing && (
              <Button
                size="1"
                variant="solid"
                color="jade"
                className="cursor-pointer text-[11px] h-7 px-2.5 shrink-0 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={onEnableEditing}
              >
                <Pencil size={11} className="mr-1" />
                Edit Conversation
              </Button>
            )}
          </div>
        )}

        {/* Section 1: Identifier / Node Name */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-neutral-700 flex items-center gap-1.5">
            <Tag size={12} className="text-neutral-400" />
            <span>Node Label / Identifier</span>
          </label>
          <TextField.Root
            size="2"
            disabled={!isEditing}
            value={data.title || ""}
            onChange={(e) => onUpdateNodeData(id, { title: e.target.value })}
            placeholder="e.g. Greeting Step"
            className="w-full !rounded-lg"
          />
        </div>

        {/* Section 1B: Switch Node Type (non-start nodes) */}
        {!isStart && onChangeNodeType && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-neutral-700 flex items-center gap-1.5">
              <ArrowLeftRight size={12} className="text-neutral-400" />
              <span>Node Type</span>
            </label>
            <Select.Root
              size="2"
              disabled={!isEditing}
              value={type || "text"}
              onValueChange={(val) => {
                const nextType = val as SwitchableNodeType;
                if (nextType !== type) {
                  setPendingSwitchType(nextType);
                }
              }}
            >
              <Select.Trigger className="w-full !rounded-lg" />
              <Select.Content position="popper">
                {SWITCHABLE_NODE_TYPES.map((t) => (
                  <Select.Item key={t.value} value={t.value}>
                    {t.label}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </div>
        )}

        {/* Section: Reuse Bot Response (type === "reuse") */}
        {isReuse && (
          <div className="space-y-3.5 pt-1 border-t border-neutral-100">
            {/* Info Banner */}
            <div className="flex items-start gap-2.5 p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs text-blue-900 leading-relaxed">
              <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                <Info size={12} className="stroke-[2.5]" />
              </div>
              <span className="text-[11px] font-medium text-blue-950">
                Using an existing bot response will also add its following flow to your conversation.
              </span>
            </div>

            {/* Target Select */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-neutral-800 flex items-center gap-1">
                <span>Select bot response</span>
                <span className="text-red-500 font-bold">*</span>
              </label>

              <Select.Root
                size="2"
                disabled={!isEditing}
                value={data.reuseTargetNodeId || "NONE"}
                onValueChange={(val) => {
                  const target = availableBotResponses?.find((n) => n.id === val);
                  onUpdateNodeData(id, {
                    reuseTargetNodeId: val === "NONE" ? null : val,
                    reuseTargetTitle: target ? target.title : null,
                    title: target ? `Reuse: ${target.title}` : "Reuse Bot Response",
                  });
                }}
              >
                <Select.Trigger
                  className="w-full !rounded-lg text-xs max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate"
                  placeholder="Select a bot response..."
                />
                <Select.Content
                  position="popper"
                  className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg"
                >
                  <Select.Item value="NONE">-- Select Bot Response --</Select.Item>
                  {(availableBotResponses || [])
                    .filter((n) => n.id !== id)
                    .map((n) => (
                      <Select.Item key={n.id} value={n.id} className="text-xs py-1.5 cursor-pointer">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-mono">
                            {n.type}
                          </span>
                          <span className="font-semibold text-neutral-800">{n.title}</span>
                          {n.snippet && (
                            <span className="text-neutral-400 text-[10px] truncate max-w-[160px]">
                              - &ldquo;{stripHtmlToText(n.snippet).slice(0, 25)}&hellip;&rdquo;
                            </span>
                          )}
                        </div>
                      </Select.Item>
                    ))}
                </Select.Content>
              </Select.Root>
            </div>
          </div>
        )}

        {/* Section 2: Message Copy */}
        {!isStart && !isReuse && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-700">
                Message Copy
              </label>
              <span className="text-[10px] text-neutral-400 font-normal">
                {isEditing ? "Select text for formatting" : "Rich text"}
              </span>
            </div>

            <MessageCopyEditor
              ref={messageEditorRef}
              disabled={!isEditing}
              value={data.text || ""}
              onChange={(html) => onUpdateNodeData(id, { text: html })}
              placeholder="Ketik template balasan pesan untuk pelanggan..."
            />

            {/* Variable Inserters */}
            {isEditing && (
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className="text-[10px] text-neutral-400 font-medium">Insert:</span>
                <button
                  type="button"
                  onClick={() => handleInsertVariable("customer_name")}
                  className="text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-2 py-0.5 hover:bg-emerald-100 hover:border-emerald-300 transition-colors cursor-pointer"
                >
                  + Name
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertVariable("phone")}
                  className="text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md px-2 py-0.5 hover:bg-emerald-100 hover:border-emerald-300 transition-colors cursor-pointer"
                >
                  + Phone
                </button>
              </div>
            )}
          </div>
        )}

        {/* Section 3: Image Attachment (Every Node) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-neutral-700 flex items-center gap-1.5">
              <ImageIcon size={12} className="text-neutral-400" />
              <span>Image Attachment (Optional)</span>
            </label>
            {isEditing && (
              <>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setImageUploadError(null);
                    setIsUploadingImage(true);
                    try {
                      const fd = new FormData();
                      fd.append("file", file);
                      const res = await fetch("/api/chatbot/media/upload", {
                        method: "POST",
                        body: fd,
                      });
                      const json = (await res.json()) as {
                        success?: boolean;
                        url?: string;
                        error?: string;
                      };
                      if (!res.ok || !json.success || !json.url) {
                        setImageUploadError(json.error || "Gagal mengunggah gambar.");
                        return;
                      }
                      onUpdateNodeData(id, { mediaUrl: json.url });
                    } catch {
                      setImageUploadError("Gagal mengunggah gambar.");
                    } finally {
                      setIsUploadingImage(false);
                    }
                  }}
                />
                <Button
                  type="button"
                  size="1"
                  variant="soft"
                  color="gray"
                  disabled={isUploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="cursor-pointer text-[10px] h-6 px-2 rounded-md font-medium"
                >
                  {isUploadingImage ? (
                    <>
                      <Loader2 size={11} className="mr-1 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload size={11} className="mr-1" />
                      Upload Image
                    </>
                  )}
                </Button>
              </>
            )}
          </div>

          <TextField.Root
            size="2"
            disabled={!isEditing}
            value={data.mediaUrl || ""}
            onChange={(e) => {
              setImageUploadError(null);
              onUpdateNodeData(id, { mediaUrl: e.target.value || null });
            }}
            placeholder="https://.../banner.png atau upload gambar"
            className="w-full !rounded-lg"
          />

          {imageUploadError && (
            <p className="text-[11px] text-red-600">{imageUploadError}</p>
          )}

          {data.mediaUrl && (
            <div className="relative overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={data.mediaUrl}
                alt="Node attachment preview"
                className="w-full max-h-40 object-contain bg-neutral-50 block"
              />
              {isEditing && (
                <button
                  type="button"
                  onClick={() => onUpdateNodeData(id, { mediaUrl: null })}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Remove image"
                  aria-label="Remove image"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Section 4A: Quick Reply Buttons (type === "button") */}
        {type === "button" && (
          <div className="space-y-2 pt-3 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-800">
                Quick Reply Buttons ({data.buttons?.length || 0}/3)
              </label>
              {isEditing && (
                <Button
                  size="1"
                  variant="soft"
                  color="blue"
                  disabled={(data.buttons?.length || 0) >= 3}
                  onClick={handleAddButton}
                  className="cursor-pointer text-[10px] h-6 px-2 rounded-md font-medium"
                >
                  <Plus size={11} className="mr-1" /> Add Button
                </Button>
              )}
            </div>

            <div className="space-y-2">
              {(data.buttons || []).map((btn, idx, arr) => (
                <div
                  key={btn.id}
                  draggable={isEditing}
                  onDragStart={() => setDragOptionIndex(idx)}
                  onDragOver={(e) => {
                    if (isEditing) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (isEditing && dragOptionIndex !== null && dragOptionIndex !== idx) {
                      handleMoveButton(dragOptionIndex, idx);
                    }
                    setDragOptionIndex(null);
                  }}
                  onDragEnd={() => setDragOptionIndex(null)}
                  className={`flex items-center gap-1 rounded-lg transition-opacity ${
                    dragOptionIndex === idx ? "opacity-50" : ""
                  }`}
                >
                  {isEditing && (
                    <span
                      className="text-neutral-300 hover:text-neutral-500 cursor-grab active:cursor-grabbing shrink-0"
                      title="Drag to reorder"
                    >
                      <GripVertical size={13} />
                    </span>
                  )}
                  <span className="text-[11px] font-bold text-neutral-400 w-4 text-center shrink-0">
                    {idx + 1}.
                  </span>
                  <TextField.Root
                    size="2"
                    disabled={!isEditing}
                    className="flex-1 !rounded-lg"
                    value={btn.label}
                    onChange={(e) => handleUpdateButton(btn.id, e.target.value)}
                    placeholder="Label tombol..."
                  />
                  {isEditing && (
                    <div className="flex items-center shrink-0">
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        disabled={idx === 0}
                        className="cursor-pointer"
                        title="Move up"
                        aria-label="Move button up"
                        onClick={() => handleMoveButton(idx, idx - 1)}
                      >
                        <ArrowUp size={12} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        disabled={idx === arr.length - 1}
                        className="cursor-pointer"
                        title="Move down"
                        aria-label="Move button down"
                        onClick={() => handleMoveButton(idx, idx + 1)}
                      >
                        <ArrowDown size={12} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="red"
                        className="rounded-lg cursor-pointer hover:bg-red-50 text-neutral-400 hover:text-red-600"
                        onClick={() => handleRemoveButton(btn.id)}
                        title="Remove button"
                        aria-label="Remove button"
                      >
                        <Trash2 size={12} />
                      </IconButton>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 4B: List Items (type === "list") */}
        {type === "list" && (
          <div className="space-y-2 pt-3 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-800">
                Menu Items ({data.listItems?.length || 0}/10)
              </label>
              {isEditing && (
                <Button
                  size="1"
                  variant="soft"
                  color="purple"
                  disabled={(data.listItems?.length || 0) >= 10}
                  onClick={handleAddListItem}
                  className="cursor-pointer text-[10px] h-6 px-2 rounded-md font-medium"
                >
                  <Plus size={11} className="mr-1" /> Add Option
                </Button>
              )}
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {(data.listItems || []).map((item, idx, arr) => (
                <div
                  key={item.id}
                  draggable={isEditing}
                  onDragStart={() => setDragOptionIndex(idx)}
                  onDragOver={(e) => {
                    if (isEditing) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (isEditing && dragOptionIndex !== null && dragOptionIndex !== idx) {
                      handleMoveListItem(dragOptionIndex, idx);
                    }
                    setDragOptionIndex(null);
                  }}
                  onDragEnd={() => setDragOptionIndex(null)}
                  className={`flex items-center gap-1 rounded-lg transition-opacity ${
                    dragOptionIndex === idx ? "opacity-50" : ""
                  }`}
                >
                  {isEditing && (
                    <span
                      className="text-neutral-300 hover:text-neutral-500 cursor-grab active:cursor-grabbing shrink-0"
                      title="Drag to reorder"
                    >
                      <GripVertical size={13} />
                    </span>
                  )}
                  <span className="text-[11px] font-bold text-neutral-400 w-4 text-center shrink-0">
                    {idx + 1}.
                  </span>
                  <TextField.Root
                    size="2"
                    disabled={!isEditing}
                    className="flex-1 !rounded-lg"
                    value={item.label}
                    onChange={(e) => handleUpdateListItem(item.id, e.target.value)}
                    placeholder="Label menu item..."
                  />
                  {isEditing && (
                    <div className="flex items-center shrink-0">
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        disabled={idx === 0}
                        className="cursor-pointer"
                        title="Move up"
                        aria-label="Move option up"
                        onClick={() => handleMoveListItem(idx, idx - 1)}
                      >
                        <ArrowUp size={12} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        disabled={idx === arr.length - 1}
                        className="cursor-pointer"
                        title="Move down"
                        aria-label="Move option down"
                        onClick={() => handleMoveListItem(idx, idx + 1)}
                      >
                        <ArrowDown size={12} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="red"
                        className="rounded-lg cursor-pointer hover:bg-red-50 text-neutral-400 hover:text-red-600"
                        onClick={() => handleRemoveListItem(item.id)}
                        title="Remove option"
                        aria-label="Remove option"
                      >
                        <Trash2 size={12} />
                      </IconButton>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section 4C: Form Template selector (type === "form") */}
        {type === "form" && (
          <div className="space-y-1.5 pt-3 border-t border-neutral-100">
            <label className="text-[11px] font-semibold text-neutral-800 flex items-center justify-between">
              <span>Target Form Template</span>
              {data.formTemplateId && (
                <span className="text-[10px] font-normal text-amber-700 font-mono">Linked</span>
              )}
            </label>
            <Select.Root
              size="2"
              disabled={!isEditing}
              value={data.formTemplateId || "NONE"}
              onValueChange={(val) => {
                const found = formTemplates.find((f) => f.id === val);
                onUpdateNodeData(id, {
                  formTemplateId: val === "NONE" ? null : val,
                  formTemplateTitle: found ? (found.category ? `[${found.category}] ${found.title}` : found.title) : null,
                });
              }}
            >
              <Select.Trigger
                className="w-full !rounded-lg max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate"
                placeholder="Select intake form..."
              />
              <Select.Content
                position="popper"
                className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg"
              >
                <Select.Item value="NONE">-- No Form Attached --</Select.Item>
                {formTemplates.map((ft) => (
                  <Select.Item key={ft.id} value={ft.id}>
                    <span className="truncate block max-w-[240px]">
                      {ft.category ? `[${ft.category}] ` : ""}{ft.title}
                    </span>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
            {formTemplates.length === 0 && (
              <p className="text-[10px] text-neutral-400 italic">
                Belum ada formulir aktif yang tersedia.
              </p>
            )}
          </div>
        )}

        {/* Section 5: Terminal Action (Assign / Resolve / None) */}
        {!isStart && !isReuse && (
          <div className="space-y-2 pt-3 border-t border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-neutral-800">
                Node Terminal Action
              </label>
              {data.action === "ASSIGN" && (
                <Badge size="1" color="amber" variant="soft" className="!text-[10px] font-medium">
                  Agent Handover
                </Badge>
              )}
              {data.action === "RESOLVE" && (
                <Badge size="1" color="green" variant="soft" className="!text-[10px] font-medium">
                  Auto-Resolve
                </Badge>
              )}
            </div>

            <Select.Root
              size="2"
              disabled={!isEditing}
              value={data.action || "NONE"}
              onValueChange={(val) =>
                onUpdateNodeData(id, { action: val as FlowNodeAction })
              }
            >
              <Select.Trigger className="w-full !rounded-lg max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate" />
              <Select.Content
                position="popper"
                className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg"
              >
                <Select.Item value="NONE">None (Continue Bot Flow)</Select.Item>
                <Select.Item value="ASSIGN">Assign (Live Agent Handover)</Select.Item>
                <Select.Item value="RESOLVE">Resolve (End Conversation)</Select.Item>
              </Select.Content>
            </Select.Root>

            {/* Handover Configuration Box */}
            {data.action === "ASSIGN" && (
              <div className="p-3 bg-amber-50/60 border border-amber-200/70 rounded-xl space-y-2 mt-2">
                <div className="flex items-center gap-1.5 text-amber-900">
                  <UserCheck size={13} className="shrink-0 text-amber-700" />
                  <span className="text-[11px] font-semibold">Service Specialization Queue</span>
                </div>
                <Select.Root
                  size="2"
                  disabled={!isEditing}
                  value={data.specialization || "PRODUK"}
                  onValueChange={(val) =>
                    onUpdateNodeData(id, { specialization: val as FlowSpecialization })
                  }
                >
                  <Select.Trigger className="w-full !rounded-lg bg-white max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate" />
                  <Select.Content
                    position="popper"
                    className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg"
                  >
                    <Select.Item value="PRODUK">Produk (Retail / Packaged Tea)</Select.Item>
                    <Select.Item value="KULINER">Kuliner (Tea House / F&B Restaurant)</Select.Item>
                  </Select.Content>
                </Select.Root>
                <div className="flex items-start gap-1.5 text-[10px] text-amber-800/80 leading-relaxed pt-0.5">
                  <Info size={12} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Sistem mendistribusikan chat secara Round-Robin ke agent aktif sesuai jam operasional.
                  </span>
                </div>
              </div>
            )}

            {/* Resolve Explanation Box */}
            {data.action === "RESOLVE" && (
              <div className="p-3 bg-emerald-50/60 border border-emerald-200/70 rounded-xl space-y-1 mt-2">
                <div className="flex items-center gap-1.5 text-emerald-900">
                  <CheckCircle2 size={13} className="shrink-0 text-emerald-700" />
                  <span className="text-[11px] font-semibold">Conversation Auto-Resolve</span>
                </div>
                <p className="text-[10px] text-emerald-800/80 leading-relaxed">
                  Percakapan ditutup otomatis dan status room pada WhatsApp diselesaikan.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pinned Bottom Footer Action */}
      {!isStart && isEditing && (
        <div className="p-3 border-t border-neutral-200/80 bg-neutral-50/60 shrink-0">
          <Button
            size="2"
            variant="soft"
            color="red"
            className="w-full cursor-pointer justify-center font-medium !rounded-lg text-xs text-red-600 hover:text-red-700 hover:bg-red-100 transition-colors"
            onClick={() => onDeleteNode(id)}
          >
            <Trash2 size={13} className="mr-1.5" />
            Delete Node
          </Button>
        </div>
      )}

      {/* Confirm Node Type Switch Warning */}
      <ConfirmDialog
        open={Boolean(pendingSwitchType)}
        onOpenChange={(open) => !open && setPendingSwitchType(null)}
        title="Switch Node Type?"
        description={(() => {
          if (!pendingSwitchType || !switchPreviewPlan) return "";
          const targetLabel =
            SWITCHABLE_NODE_TYPES.find((t) => t.value === pendingSwitchType)?.label ||
            pendingSwitchType;
          const parts = [
            `Switch this node from "${meta.label}" to "${targetLabel}". Incoming connections will be kept.`,
          ];
          if (switchPreviewPlan.truncatedOptionCount > 0) {
            parts.push(
              `Warning: ${switchPreviewPlan.truncatedOptionCount} extra option(s) beyond the 3-button limit will be removed.`
            );
          }
          if (switchPreviewPlan.removedOutgoingCount > 0) {
            parts.push(
              `Warning: ${switchPreviewPlan.removedOutgoingCount} outgoing connection(s) are incompatible with "${targetLabel}" and will be unlinked.`
            );
          } else if (switchPreviewPlan.preservedOutgoingCount > 0) {
            parts.push(
              `${switchPreviewPlan.preservedOutgoingCount} outgoing connection(s) will remain connected.`
            );
          }
          return parts.join(" ");
        })()}
        confirmLabel="Switch Type"
        cancelLabel="Cancel"
        color="amber"
        onConfirm={() => {
          if (pendingSwitchType && onChangeNodeType) {
            onChangeNodeType(id, pendingSwitchType);
          }
          setPendingSwitchType(null);
        }}
      />
    </div>
  );
}
