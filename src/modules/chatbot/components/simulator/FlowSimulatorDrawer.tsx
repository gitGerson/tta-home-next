"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  RotateCcw,
  Bot,
  FileText,
  SendHorizontal,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Upload,
  Eye,
  ShieldCheck,
} from "lucide-react";
import type { CustomFlowNode, FlowButtonOption, FlowListOption } from "../../types";
import type { FormTemplateDTO, FormFieldDefinition } from "@/modules/forms/types";
import type { TncConfigDTO } from "@/modules/conversations/types";
import { getTncConfigAction } from "@/modules/conversations/actions";
import { DEFAULT_TNC_CONFIG } from "@/modules/conversations/services/tnc.service";
import { CustomerTncModal } from "@/modules/conversations/components/CustomerTncModal";
import { sanitizeHtml } from "@/lib/sanitize";
import { isHtmlContent } from "../../utils/rich-text";
import type { Edge } from "@xyflow/react";

interface FlowSimulatorDrawerProps {
  open: boolean;
  onClose: () => void;
  nodes: CustomFlowNode[];
  edges: Edge[];
  formTemplates?: FormTemplateDTO[];
}

const DEFAULT_FALLBACK_FIELDS: FormFieldDefinition[] = [
  {
    id: "sim_name",
    name: "customer_name",
    label: "Nama Lengkap",
    type: "TEXT",
    placeholder: "Masukkan nama lengkap Anda...",
    required: true,
  },
  {
    id: "sim_category",
    name: "complaint_type",
    label: "Jenis Keluhan",
    type: "SELECT",
    options: ["Kualitas Produk", "Kemasan Rusak", "Pelayanan Outlet", "Lainnya"],
    required: true,
  },
  {
    id: "sim_details",
    name: "description",
    label: "Detail Keluhan",
    type: "TEXTAREA",
    placeholder: "Ceritakan detail keluhan atau kendala Anda...",
    required: true,
  },
  {
    id: "sim_evidence",
    name: "evidence_photo",
    label: "Foto Bukti (Opsional)",
    type: "FILE",
    accept: "image/*,.pdf",
    maxSizeMb: 10,
    required: false,
  },
];

interface SimMessage {
  id: string;
  nodeId?: string;
  sender: "BOT" | "USER" | "SYSTEM";
  text: string;
  mediaUrl?: string | null;
  buttons?: FlowButtonOption[];
  listItems?: FlowListOption[];
  formTemplateId?: string | null;
  formTitle?: string | null;
  isAction?: boolean;
  time: string;
  isAnswered?: boolean;
  selectedOptionId?: string | null;
  selectedOptionLabel?: string | null;
  formSubmission?: {
    formTitle: string;
    ticketNo: string;
    fields: Array<{ label: string; value: string; imageUrl?: string }>;
  };
}

function formatSimTime(): string {
  return new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function resolveTargetNode(node: CustomFlowNode, allNodes: CustomFlowNode[]): CustomFlowNode {
  let current = node;
  const visited = new Set<string>([node.id]);

  while (current.type === "reuse" && current.data.reuseTargetNodeId) {
    const next = allNodes.find((n) => n.id === current.data.reuseTargetNodeId);
    if (!next || visited.has(next.id)) {
      break;
    }
    visited.add(next.id);
    current = next;
  }

  return current;
}

interface NodeTraversalResult {
  messages: SimMessage[];
  lastInteractiveNodeId: string | null;
}

function traverseAutoNodes(
  startTargetNode: CustomFlowNode,
  nodes: CustomFlowNode[],
  edges: Edge[],
  nextId: (prefix: string) => string
): NodeTraversalResult {
  const resultMessages: SimMessage[] = [];
  const visited = new Set<string>();
  let current: CustomFlowNode | null = startTargetNode;
  let lastNodeId: string | null = null;
  let hopCount = 0;

  while (current && hopCount < 10) {
    hopCount++;
    const resolved = resolveTargetNode(current, nodes);

    if (visited.has(resolved.id)) {
      break;
    }
    visited.add(resolved.id);
    lastNodeId = resolved.id;

    // Log reuse jump indicator if applicable
    if (resolved.id !== current.id) {
      resultMessages.push({
        id: nextId("sys_reuse"),
        sender: "SYSTEM",
        text: `⤷ Jumped to reused bot response: "${resolved.data.title || resolved.id}"`,
        time: formatSimTime(),
      });
    }

    // Determine message text
    let botText = resolved.data.text?.trim() || "";
    if (!botText) {
      if (resolved.type === "button") {
        botText = "Silakan pilih salah satu opsi di bawah ini:";
      } else if (resolved.type === "list") {
        botText = "Silakan pilih dari menu berikut:";
      } else if (resolved.type === "form") {
        botText = "Silakan lengkapi formulir berikut:";
      } else {
        botText = resolved.data.title || "Halo! Selamat datang di Tong Tji Customer Care.";
      }
    }

    // Push bot message
    resultMessages.push({
      id: nextId(`m_${resolved.id}`),
      nodeId: resolved.id,
      sender: "BOT",
      text: botText,
      mediaUrl: resolved.data.mediaUrl,
      buttons: resolved.data.buttons,
      listItems: resolved.data.listItems,
      formTemplateId: resolved.data.formTemplateId,
      formTitle:
        resolved.data.formTemplateTitle ||
        (resolved.type === "form" ? resolved.data.title || "Formulir Pengaduan" : null),
      time: formatSimTime(),
    });

    // Check terminal actions
    if (resolved.data.action === "ASSIGN") {
      resultMessages.push({
        id: nextId("act_assign"),
        sender: "SYSTEM",
        text: `🎯 Dialihkan ke Tim Layanan (${resolved.data.specialization || "General"})`,
        isAction: true,
        time: formatSimTime(),
      });
      break;
    } else if (resolved.data.action === "RESOLVE") {
      resultMessages.push({
        id: nextId("act_resolve"),
        sender: "SYSTEM",
        text: "🏁 Sesi percakapan diselesaikan",
        isAction: true,
        time: formatSimTime(),
      });
      break;
    }

    // If node is interactive (has buttons or list options or is form), pause traversal to wait for user
    const hasButtons =
      resolved.type === "button" &&
      Array.isArray(resolved.data.buttons) &&
      resolved.data.buttons.length > 0;
    const hasList =
      resolved.type === "list" &&
      Array.isArray(resolved.data.listItems) &&
      resolved.data.listItems.length > 0;
    const isForm = resolved.type === "form";

    if (hasButtons || hasList || isForm) {
      break;
    }

    // Otherwise, this is a non-interactive node (e.g. text). Follow its outgoing edge automatically!
    const outgoingEdge = edges.find((e) => e.source === resolved.id);
    if (!outgoingEdge) {
      break;
    }

    const nextHopNode = nodes.find((n) => n.id === outgoingEdge.target);
    if (!nextHopNode) {
      break;
    }

    current = nextHopNode;
  }

  return {
    messages: resultMessages,
    lastInteractiveNodeId: lastNodeId,
  };
}

export function FlowSimulatorDrawer({
  open,
  onClose,
  nodes,
  edges,
  formTemplates = [],
}: FlowSimulatorDrawerProps) {
  const [messages, setMessages] = useState<SimMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [activeFormPrompt, setActiveFormPrompt] = useState<{
    messageId: string;
    nodeId: string;
    formTemplateId?: string | null;
    formTitle: string;
  } | null>(null);
  const [simFormData, setSimFormData] = useState<Record<string, unknown>>({});
  const [simFilePreviews, setSimFilePreviews] = useState<Record<string, string>>({});
  const [simFormError, setSimFormError] = useState<string | null>(null);
  const [simSubmittedTicketNo, setSimSubmittedTicketNo] = useState<string | null>(null);
  const [previewFormSubmission, setPreviewFormSubmission] = useState<
    NonNullable<SimMessage["formSubmission"]> | null
  >(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [tncConfig, setTncConfig] = useState<TncConfigDTO>(DEFAULT_TNC_CONFIG);
  const [showSimTncPreview, setShowSimTncPreview] = useState(false);
  const msgCounter = useRef(0);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback((smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    } else {
      messagesEndRef.current?.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
      });
    }
  }, []);

  const nextId = useCallback((prefix: string) => {
    msgCounter.current += 1;
    return `${prefix}_${msgCounter.current}`;
  }, []);

  // Initialize simulation on open or reset
  const resetSimulation = useCallback(() => {
    setShowSimTncPreview(false);
    setActiveFormPrompt(null);
    setSimFormData({});
    setSimFilePreviews({});
    setSimFormError(null);
    setSimSubmittedTicketNo(null);
    setPreviewFormSubmission(null);
    setLightboxImageUrl(null);
    const startNode = nodes.find((n) => n.type === "start");
    if (!startNode) {
      setMessages([
        {
          id: nextId("m_err"),
          sender: "SYSTEM",
          text: "Start node belum ditemukan dalam alur percakapan.",
          time: formatSimTime(),
        },
      ]);
      return;
    }

    const firstEdge = edges.find((e) => e.source === startNode.id);
    if (!firstEdge) {
      setMessages([
        {
          id: nextId("m_start_unconnected"),
          sender: "SYSTEM",
          text: "Alur dimulai. Start node belum dihubungkan ke langkah manapun.",
          time: formatSimTime(),
        },
      ]);
      return;
    }

    const initialMessages: SimMessage[] = [];

    const rawFirstNode = nodes.find((n) => n.id === firstEdge.target);
    if (rawFirstNode) {
      const { messages: traversedMessages, lastInteractiveNodeId } = traverseAutoNodes(
        rawFirstNode,
        nodes,
        edges,
        nextId
      );
      initialMessages.push(...traversedMessages);
      setCurrentNodeId(lastInteractiveNodeId);
    }

    setMessages(initialMessages);
    setTimeout(() => scrollToBottom(false), 50);
  }, [nodes, edges, nextId, scrollToBottom]);

  useEffect(() => {
    if (open) {
      resetSimulation();
      void getTncConfigAction().then((res) => {
        if (res.success && res.data) {
          setTncConfig(res.data);
        }
      });
    }
  }, [open, resetSimulation]);

  useEffect(() => {
    scrollToBottom(true);
  }, [messages, scrollToBottom]);

  const handleUserChoice = (
    messageId: string,
    optionLabel: string,
    sourceNodeId: string,
    sourceHandleId?: string,
    formSubmission?: SimMessage["formSubmission"]
  ) => {
    // 1. Guard against clicking an already answered message
    const targetMsg = messages.find((m) => m.id === messageId);
    if (targetMsg?.isAnswered) {
      return;
    }

    // 2. Mark all existing messages up to and including messageId as answered
    const updatedMessages = messages.map((m) => {
      if (m.id === messageId) {
        return {
          ...m,
          isAnswered: true,
          selectedOptionLabel: optionLabel,
          selectedOptionId: sourceHandleId || optionLabel,
        };
      }
      return { ...m, isAnswered: true };
    });

    // 3. Add user reply bubble
    const userMsg: SimMessage = {
      id: nextId("u"),
      sender: "USER",
      text: optionLabel,
      time: formatSimTime(),
      formSubmission,
    };

    // 4. Find outgoing edge from the specific source node that owned the option
    const effectiveNodeId = sourceNodeId || currentNodeId;
    const matchingEdge = edges.find((e) => {
      if (e.source !== effectiveNodeId) return false;
      if (sourceHandleId && e.sourceHandle) {
        return e.sourceHandle === sourceHandleId;
      }
      return true;
    });

    if (!matchingEdge) {
      setMessages([
        ...updatedMessages,
        userMsg,
        {
          id: nextId("sys_nomatch"),
          sender: "SYSTEM",
          text: `Tidak ada alur yang terhubung dari pilihan "${optionLabel}".`,
          time: formatSimTime(),
        },
      ]);
      return;
    }

    const nextNode = nodes.find((n) => n.id === matchingEdge.target);
    if (!nextNode) {
      setMessages([
        ...updatedMessages,
        userMsg,
        {
          id: nextId("sys_notarget"),
          sender: "SYSTEM",
          text: "Node tujuan alur tidak ditemukan.",
          time: formatSimTime(),
        },
      ]);
      return;
    }

    const { messages: traversedMessages, lastInteractiveNodeId } = traverseAutoNodes(
      nextNode,
      nodes,
      edges,
      nextId
    );

    setMessages([...updatedMessages, userMsg, ...traversedMessages]);
    setCurrentNodeId(lastInteractiveNodeId);
  };

  const handleFreeTextSubmit = (text: string) => {
    // Find the last interactive message that hasn't been answered yet
    const lastInteractiveMsg = [...messages]
      .reverse()
      .find(
        (m) =>
          m.sender === "BOT" &&
          !m.isAnswered &&
          ((m.buttons && m.buttons.length > 0) ||
            (m.listItems && m.listItems.length > 0) ||
            Boolean(m.formTitle))
      );

    if (!lastInteractiveMsg || !lastInteractiveMsg.nodeId) {
      const userMsg: SimMessage = {
        id: nextId("u"),
        sender: "USER",
        text,
        time: formatSimTime(),
      };
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: nextId("sys_help"),
          sender: "SYSTEM",
          text: "Pesan simulasi diterima. Saat ini tidak ada langkah interaktif yang menunggu input.",
          time: formatSimTime(),
        },
      ]);
      return;
    }

    // Match button options
    if (lastInteractiveMsg.buttons && lastInteractiveMsg.buttons.length > 0) {
      const matchedBtn = lastInteractiveMsg.buttons.find(
        (b) => b.label.toLowerCase() === text.toLowerCase()
      );
      if (matchedBtn) {
        handleUserChoice(
          lastInteractiveMsg.id,
          matchedBtn.label,
          lastInteractiveMsg.nodeId,
          matchedBtn.id
        );
        return;
      }
    }

    // Match list options
    if (lastInteractiveMsg.listItems && lastInteractiveMsg.listItems.length > 0) {
      const num = parseInt(text, 10);
      if (!isNaN(num) && num >= 1 && num <= lastInteractiveMsg.listItems.length) {
        const item = lastInteractiveMsg.listItems[num - 1];
        handleUserChoice(
          lastInteractiveMsg.id,
          item.label,
          lastInteractiveMsg.nodeId,
          item.id
        );
        return;
      }
      const matchedItem = lastInteractiveMsg.listItems.find(
        (it) => it.label.toLowerCase() === text.toLowerCase()
      );
      if (matchedItem) {
        handleUserChoice(
          lastInteractiveMsg.id,
          matchedItem.label,
          lastInteractiveMsg.nodeId,
          matchedItem.id
        );
        return;
      }
    }

    // Try default outgoing edge from the active node
    const outgoing = edges.find((e) => e.source === lastInteractiveMsg.nodeId);
    if (outgoing) {
      handleUserChoice(
        lastInteractiveMsg.id,
        text,
        lastInteractiveMsg.nodeId,
        outgoing.sourceHandle || undefined
      );
      return;
    }

    const userMsg: SimMessage = {
      id: nextId("u"),
      sender: "USER",
      text,
      time: formatSimTime(),
    };
    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: nextId("sys_help"),
        sender: "SYSTEM",
        text: "Ketik teks simulasi diterima. Silakan pilih opsi atau tombol yang tersedia di atas.",
        time: formatSimTime(),
      },
    ]);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[420px] max-w-full bg-[#f8fafc] shadow-2xl z-50 border-l border-gray-200 flex flex-col font-sans animate-in slide-in-from-right duration-200">
      {/* Top Header - Exact Tong Tji Customer Care Green */}
      <header className="sticky top-0 z-20 bg-[#15803d] text-white px-4 py-3 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/15 border border-white/20 flex items-center justify-center font-bold text-sm tracking-wider text-white shadow-inner shrink-0">
            TT
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight flex items-center gap-1.5 text-white">
              Tong Tji Customer Care
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            </h1>
            <p className="text-[11px] text-emerald-100/90 leading-tight">
              Preview Simulator • Layanan Resmi
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSimTncPreview(true)}
            title="Pratinjau Syarat & Kebijakan Privasi"
            className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/12 hover:bg-white/20 border border-white/25 px-2 py-0.5 rounded-full text-emerald-50 mr-1 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3 h-3" />
            <span>S&amp;K</span>
          </button>
          <span className="text-[10px] font-medium bg-emerald-800/60 border border-emerald-700/80 px-2 py-0.5 rounded-full text-emerald-100 mr-1 select-none">
            Live Chat
          </span>
          <button
            type="button"
            onClick={resetSimulation}
            title="Ulangi Simulasi"
            className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Tutup Simulator"
            className="w-7 h-7 rounded-lg text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area Wrapper */}
      <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        {/* Read-Only T&C Preview when clicking S&K in Simulator Header */}
        {showSimTncPreview && (
          <CustomerTncModal
            config={tncConfig}
            onClose={() => setShowSimTncPreview(false)}
          />
        )}

        <div
          ref={chatContainerRef}
          className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 relative overscroll-y-contain [will-change:scroll-position]"
        >
          {/* Date Divider */}
        <div className="flex items-center justify-center my-1 select-none w-full">
          <span className="text-[11px] font-medium text-gray-500 bg-gray-100/95 px-3 py-0.5 rounded-full border border-gray-200/90 shadow-2xs">
            Hari Ini
          </span>
        </div>

        {/* Message Stream */}
        {messages.map((m) => {
          if (m.sender === "SYSTEM") {
            return (
              <div key={m.id} className="flex justify-center my-1 select-none w-full">
                {m.isAction ? (
                  <span className="text-[11px] px-3.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-full font-semibold inline-flex items-center gap-1.5 shadow-2xs text-center">
                    {m.text}
                  </span>
                ) : (
                  <span className="text-[10px] text-gray-600 bg-gray-100/95 px-3 py-0.5 rounded-full border border-gray-200/90 shadow-2xs text-center max-w-[90%]">
                    {m.text}
                  </span>
                )}
              </div>
            );
          }

          if (m.sender === "USER") {
            return (
              <div key={m.id} className="flex flex-col items-end self-end max-w-[85%]">
                <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-gray-400">
                  <span className="font-semibold text-gray-700">Anda</span>
                  <span>•</span>
                  <span className="font-mono text-[10px]">{m.time}</span>
                </div>
                {m.formSubmission ? (
                  <button
                    type="button"
                    onClick={() => setPreviewFormSubmission(m.formSubmission!)}
                    className="p-2.5 px-3 rounded-2xl rounded-tr-xs bg-[#15803d] hover:bg-[#166534] active:scale-98 text-white shadow-sm border border-emerald-700 flex items-center gap-2.5 text-left transition-all cursor-pointer group"
                    title="Klik untuk melihat detail respons formulir"
                  >
                    <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-white" />
                    </div>
                    <div className="min-w-0 pr-1">
                      <div className="text-xs font-bold leading-tight text-white flex items-center gap-1.5">
                        <span>Response Form</span>
                      </div>
                      <span className="text-[10px] text-emerald-100/90 flex items-center gap-1 mt-0.5">
                        <Eye className="w-3 h-3 shrink-0" />
                        <span>Klik untuk pratinjau isian</span>
                      </span>
                    </div>
                  </button>
                ) : (
                  <div className="p-3 rounded-2xl rounded-tr-xs bg-[#15803d] text-white text-xs sm:text-[13px] leading-relaxed shadow-2xs break-words">
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  </div>
                )}
              </div>
            );
          }

          // BOT Message
          return (
            <div key={m.id} className="flex flex-col items-start self-start max-w-[88%] w-full">
              {/* Bot Header */}
              <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-gray-400">
                <div className="w-4 h-4 rounded-full bg-emerald-100 text-[#15803d] flex items-center justify-center">
                  <Bot className="w-2.5 h-2.5" />
                </div>
                <span className="font-semibold text-gray-700">Tong Tji Bot</span>
                <span>•</span>
                <span className="font-mono text-[10px]">{m.time}</span>
              </div>

              {/* Bot Bubble */}
              <div className="p-3 rounded-2xl rounded-tl-xs overflow-hidden bg-white text-gray-800 border border-gray-200/80 text-xs sm:text-[13px] leading-relaxed shadow-2xs w-full break-words space-y-2">
                {/* Header Media Image (flush edge-to-edge at top of bubble) */}
                {m.mediaUrl && (
                  <div className="-mx-3 -mt-3 mb-2.5 border-b border-black/5 bg-neutral-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.mediaUrl}
                      alt="Media Lampiran"
                      className="w-full h-auto max-h-80 object-contain block"
                    />
                  </div>
                )}

                {/* Text Content */}
                {m.text && (
                  isHtmlContent(m.text) ? (
                    <div
                      className="tiptap-content break-words [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:bg-gray-100 [&_code]:text-emerald-700 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-sm [&_code]:font-mono [&_a]:text-[#15803d] [&_a]:underline [&_a]:font-medium hover:[&_a]:text-emerald-800"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(m.text) }}
                    />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.text}</p>
                  )
                )}

                {/* Interactive Button Options */}
                {m.buttons && m.buttons.length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-1.5 w-full">
                    {m.buttons.map((btn) => {
                      const isThisSelected =
                        m.isAnswered &&
                        (m.selectedOptionId === btn.id || m.selectedOptionLabel === btn.label);

                      // If prompt is already answered
                      if (m.isAnswered) {
                        if (isThisSelected) {
                          return (
                            <div
                              key={btn.id}
                              className="w-full py-2 px-3 bg-emerald-50 text-emerald-950 border border-emerald-300 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-between select-none"
                            >
                              <span className="truncate pr-2">{btn.label}</span>
                              <span className="text-emerald-700 text-xs font-bold shrink-0 flex items-center gap-1">
                                ✓ Terpilih
                              </span>
                            </div>
                          );
                        }
                        // Unselected in answered prompt: disabled and dimmed
                        return (
                          <div
                            key={btn.id}
                            className="w-full py-2 px-3 bg-gray-50/80 text-gray-400 border border-gray-200/60 rounded-xl text-xs font-normal shadow-2xs flex items-center justify-between opacity-50 select-none cursor-not-allowed"
                          >
                            <span className="truncate pr-2">{btn.label}</span>
                          </div>
                        );
                      }

                      // Active button
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() =>
                            handleUserChoice(
                              m.id,
                              btn.label,
                              m.nodeId || currentNodeId || "",
                              btn.id
                            )
                          }
                          className="w-full py-2 px-3 bg-white hover:bg-emerald-50 active:bg-emerald-100 text-emerald-950 border border-emerald-200/90 rounded-xl text-xs font-semibold shadow-2xs hover:border-emerald-300 transition-all cursor-pointer text-left flex items-center justify-between group"
                        >
                          <span className="truncate pr-2">{btn.label}</span>
                          <span className="text-emerald-600 group-hover:translate-x-0.5 transition-transform text-xs font-bold shrink-0">
                            →
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Interactive List Menu Items */}
                {m.listItems && m.listItems.length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-1.5 w-full">
                    {m.listItems.map((item, idx) => {
                      const isThisSelected =
                        m.isAnswered &&
                        (m.selectedOptionId === item.id || m.selectedOptionLabel === item.label);

                      if (m.isAnswered) {
                        if (isThisSelected) {
                          return (
                            <div
                              key={item.id}
                              className="w-full py-2 px-3 bg-purple-50 text-purple-950 border border-purple-300 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-between select-none"
                            >
                              <div className="flex items-center gap-2 truncate pr-2">
                                <span className="font-semibold text-purple-700 font-mono text-[11px] shrink-0">
                                  {idx + 1}.
                                </span>
                                <span className="truncate">{item.label}</span>
                              </div>
                              <span className="text-purple-700 text-xs font-bold shrink-0">
                                ✓ Terpilih
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={item.id}
                            className="w-full py-2 px-3 bg-gray-50/80 text-gray-400 border border-gray-200/60 rounded-xl text-xs font-normal shadow-2xs flex items-center justify-between opacity-50 select-none cursor-not-allowed"
                          >
                            <div className="flex items-center gap-2 truncate pr-2">
                              <span className="font-mono text-[11px] text-gray-400 shrink-0">
                                {idx + 1}.
                              </span>
                              <span className="truncate">{item.label}</span>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            handleUserChoice(
                              m.id,
                              item.label,
                              m.nodeId || currentNodeId || "",
                              item.id
                            )
                          }
                          className="w-full py-2 px-3 bg-white hover:bg-purple-50 active:bg-purple-100 text-purple-950 border border-purple-200/90 rounded-xl text-xs font-medium shadow-2xs hover:border-purple-300 transition-all cursor-pointer text-left flex items-center justify-between group"
                        >
                          <div className="flex items-center gap-2 truncate pr-2">
                            <span className="font-semibold text-purple-700 font-mono text-[11px] shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="truncate">{item.label}</span>
                          </div>
                          <span className="text-purple-600 group-hover:translate-x-0.5 transition-transform text-xs font-bold shrink-0">
                            →
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Form Intake Card */}
                {m.formTitle && (
                  <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/95 text-gray-900 border border-emerald-200 shadow-2xs space-y-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-xs text-gray-900 leading-tight">
                          {m.formTitle}
                        </p>
                        <span className="text-[10px] text-emerald-800 font-medium">
                          Formulir Resmi Tong Tji
                        </span>
                      </div>
                    </div>
                    {m.isAnswered ? (
                      <div className="w-full py-2 px-3 bg-white/80 text-emerald-900 border border-emerald-300/80 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-center gap-1.5 select-none">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Formulir Telah Dikirim</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          const matchedTemplate =
                            formTemplates.find((ft) => ft.id === m.formTemplateId) ||
                            formTemplates.find(
                              (ft) => ft.title.toLowerCase() === (m.formTitle || "").toLowerCase()
                            );
                          const fieldsToInit = matchedTemplate?.fields || DEFAULT_FALLBACK_FIELDS;
                          const initialValues: Record<string, unknown> = {};
                          fieldsToInit.forEach((f) => {
                            initialValues[f.name] = f.type === "CHECKBOX" ? [] : "";
                          });
                          setSimFormData(initialValues);
                          setSimFilePreviews({});
                          setSimFormError(null);
                          setSimSubmittedTicketNo(null);
                          setActiveFormPrompt({
                            messageId: m.id,
                            nodeId: m.nodeId || currentNodeId || "",
                            formTemplateId: m.formTemplateId,
                            formTitle: matchedTemplate?.title || m.formTitle || "Formulir Pengaduan",
                          });
                        }}
                        className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Isi Formulir Sekarang</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Bottom Composer - Exactly like Customer Web Chat */}
      <footer className="bg-white border-t border-gray-200 p-3 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = inputText.trim();
            if (!val) return;
            setInputText("");
            handleFreeTextSubmit(val);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            className="p-2 hover:bg-gray-100 text-gray-400 rounded-xl transition-colors cursor-not-allowed shrink-0"
            title="Lampiran file (Hanya simulasi)"
          >
            <Paperclip className="w-5 h-5" />
          </button>
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ketik pesan Anda di sini..."
            className="flex-1 bg-gray-50 border border-gray-200 px-3.5 py-2 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-600/40 focus:bg-white transition-all shadow-inner"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            className="w-9 h-9 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 disabled:hover:bg-[#15803d] text-white flex items-center justify-center shrink-0 shadow-2xs transition-all cursor-pointer"
            title="Kirim pesan"
          >
            <SendHorizontal className="w-4 h-4" />
          </button>
        </form>
      </footer>

      {/* Interactive Simulated Form Fill Modal Overlay */}
      {activeFormPrompt && (() => {
        const matchedTemplate =
          formTemplates.find((ft) => ft.id === activeFormPrompt.formTemplateId) ||
          formTemplates.find(
            (ft) => ft.title.toLowerCase() === activeFormPrompt.formTitle.toLowerCase()
          );
        const activeFields = matchedTemplate?.fields || DEFAULT_FALLBACK_FIELDS;

        const handleSimFieldChange = (fieldName: string, value: unknown) => {
          setSimFormData((prev) => ({ ...prev, [fieldName]: value }));
        };

        const handleSimCheckboxToggle = (fieldName: string, optionValue: string) => {
          const current = (simFormData[fieldName] as string[]) || [];
          const exists = current.includes(optionValue);
          const updated = exists
            ? current.filter((item) => item !== optionValue)
            : [...current, optionValue];
          handleSimFieldChange(fieldName, updated);
        };

        const handleSimSubmit = (e: React.FormEvent) => {
          e.preventDefault();
          setSimFormError(null);

          for (const field of activeFields) {
            if (field.required) {
              const val = simFormData[field.name];
              if (
                val === undefined ||
                val === null ||
                val === "" ||
                (Array.isArray(val) && val.length === 0)
              ) {
                setSimFormError(`Kolom "${field.label}" wajib diisi.`);
                return;
              }
            }
          }

          const ticketNo = `SIM-TT-${Math.floor(1000 + Math.random() * 9000)}`;
          setSimSubmittedTicketNo(ticketNo);
        };

        const handleFinishFormAndAdvance = () => {
          const submittedFields = activeFields
            .map((f) => {
              const val = simFormData[f.name];
              const imageUrl = simFilePreviews[f.name];
              if (val === undefined || val === null || val === "") {
                return { label: f.label, value: "-" };
              }
              if (Array.isArray(val)) {
                return { label: f.label, value: val.length > 0 ? val.join(", ") : "-" };
              }
              return { label: f.label, value: String(val), imageUrl };
            });

          const promptToAdvance = activeFormPrompt;
          const ticketNo = simSubmittedTicketNo || "SIM-TT-0001";
          setActiveFormPrompt(null);
          setSimSubmittedTicketNo(null);

          handleUserChoice(
            promptToAdvance.messageId,
            "Response Form",
            promptToAdvance.nodeId,
            undefined,
            {
              formTitle: matchedTemplate?.title || promptToAdvance.formTitle,
              ticketNo,
              fields: submittedFields,
            }
          );
        };

        return (
          <div className="absolute inset-0 z-40 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-h-[88%] overflow-hidden flex flex-col border border-gray-200">
              {/* Modal Header */}
              <div className="p-3.5 border-b border-gray-100 flex items-center justify-between bg-emerald-50/60 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                      {matchedTemplate?.title || activeFormPrompt.formTitle}
                    </h2>
                    <span className="text-[10px] text-emerald-800 font-medium block">
                      {matchedTemplate
                        ? `Simulasi Formulir • ${matchedTemplate.category}`
                        : "Simulasi Formulir (Template Contoh)"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFormPrompt(null)}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 overflow-y-auto flex-1 space-y-3.5 text-xs">
                {simSubmittedTicketNo ? (
                  <div className="py-6 flex flex-col items-center text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Formulir Berhasil Terkirim!
                    </h3>
                    <p className="text-gray-600 max-w-xs leading-relaxed text-xs">
                      Simulasi pengisian formulir selesai. Nomor tiket simulasi yang dihasilkan:
                    </p>
                    <div className="p-2 px-4 bg-emerald-50 border border-emerald-200 rounded-xl font-mono font-bold text-emerald-800 text-sm">
                      #{simSubmittedTicketNo}
                    </div>
                    <button
                      type="button"
                      onClick={handleFinishFormAndAdvance}
                      className="mt-2 w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition-colors cursor-pointer"
                    >
                      Tutup & Lanjutkan Simulasi Chat
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSimSubmit} className="space-y-3.5">
                    {matchedTemplate?.description && (
                      <div className="p-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-gray-600 text-[11px] leading-relaxed">
                        {matchedTemplate.description}
                      </div>
                    )}

                    {!matchedTemplate && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-800 text-[11px] leading-relaxed">
                        Node Form ini belum memilih Form Template spesifik di Inspector, sehingga menampilkan field contoh.
                      </div>
                    )}

                    {simFormError && (
                      <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        <span>{simFormError}</span>
                      </div>
                    )}

                    {activeFields.map((field) => (
                      <div key={field.id} className="space-y-1">
                        <label className="font-semibold text-gray-800 block text-xs">
                          {field.label}
                          {field.required && <span className="text-red-500 ml-1">*</span>}
                        </label>

                        {field.type === "TEXT" && (
                          <input
                            type="text"
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            placeholder={field.placeholder || `Masukkan ${field.label.toLowerCase()}...`}
                            value={String(simFormData[field.name] || "")}
                            onChange={(e) => handleSimFieldChange(field.name, e.target.value)}
                          />
                        )}

                        {field.type === "TEXTAREA" && (
                          <textarea
                            rows={3}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            placeholder={field.placeholder || "Jelaskan secara lengkap..."}
                            value={String(simFormData[field.name] || "")}
                            onChange={(e) => handleSimFieldChange(field.name, e.target.value)}
                          />
                        )}

                        {field.type === "NUMBER" && (
                          <input
                            type="number"
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            placeholder={field.placeholder || "0"}
                            value={String(simFormData[field.name] || "")}
                            onChange={(e) => handleSimFieldChange(field.name, e.target.value)}
                          />
                        )}

                        {field.type === "DATE" && (
                          <input
                            type="date"
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            value={String(simFormData[field.name] || "")}
                            onChange={(e) => handleSimFieldChange(field.name, e.target.value)}
                          />
                        )}

                        {field.type === "SELECT" && (
                          <select
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                            value={String(simFormData[field.name] || "")}
                            onChange={(e) => handleSimFieldChange(field.name, e.target.value)}
                          >
                            <option value="">Pilih opsi...</option>
                            {(field.options || []).map((opt, i) => (
                              <option key={i} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {field.type === "RADIO" && (
                          <div className="space-y-1.5 pt-0.5">
                            {(field.options || []).map((opt, i) => (
                              <label
                                key={i}
                                className="flex items-center gap-2 cursor-pointer text-gray-700 select-none"
                              >
                                <input
                                  type="radio"
                                  name={`sim_${field.name}`}
                                  value={opt}
                                  checked={simFormData[field.name] === opt}
                                  onChange={() => handleSimFieldChange(field.name, opt)}
                                  className="text-emerald-600 focus:ring-emerald-500"
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}

                        {field.type === "CHECKBOX" && (
                          <div className="space-y-1.5 pt-0.5">
                            {(field.options || []).map((opt, i) => {
                              const checked = ((simFormData[field.name] as string[]) || []).includes(opt);
                              return (
                                <label
                                  key={i}
                                  className="flex items-center gap-2 cursor-pointer text-gray-700 select-none"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => handleSimCheckboxToggle(field.name, opt)}
                                    className="rounded text-emerald-600 focus:ring-emerald-500"
                                  />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {field.type === "FILE" && (
                          <div className="border border-dashed border-gray-300 rounded-xl p-2.5 bg-gray-50/50 hover:bg-gray-50 transition-colors">
                            {simFormData[field.name] ? (
                              <div className="space-y-2">
                                {simFilePreviews[field.name] && (
                                  <button
                                    type="button"
                                    onClick={() => setLightboxImageUrl(simFilePreviews[field.name])}
                                    className="block w-full overflow-hidden rounded-lg border border-gray-200 bg-white cursor-pointer group relative"
                                    title="Klik untuk memperbesar gambar"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={simFilePreviews[field.name]}
                                      alt={String(simFormData[field.name])}
                                      className="max-h-40 w-full object-cover group-hover:opacity-90 transition-opacity"
                                    />
                                  </button>
                                )}
                                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-emerald-200">
                                  <div className="flex items-center gap-2 truncate">
                                    <Paperclip className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="font-medium text-emerald-900 truncate">
                                      {String(simFormData[field.name])}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSimFieldChange(field.name, "");
                                      setSimFilePreviews((prev) => {
                                        const next = { ...prev };
                                        delete next[field.name];
                                        return next;
                                      });
                                    }}
                                    className="text-gray-400 hover:text-red-500 ml-2 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center gap-1 cursor-pointer py-1.5">
                                <Upload className="w-4 h-4 text-gray-400" />
                                <span className="font-semibold text-gray-700 text-[11px]">
                                  Pilih Foto / File Bukti (Simulasi)
                                </span>
                                <span className="text-[10px] text-gray-400">
                                  {field.accept || "Foto atau dokumen"} • Maks. {field.maxSizeMb || 10} MB
                                </span>
                                <input
                                  type="file"
                                  accept={field.accept}
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) {
                                      handleSimFieldChange(field.name, f.name);
                                      const isImg =
                                        f.type.startsWith("image/") ||
                                        /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(f.name);
                                      if (isImg) {
                                        const objUrl = URL.createObjectURL(f);
                                        setSimFilePreviews((prev) => ({
                                          ...prev,
                                          [field.name]: objUrl,
                                        }));
                                      }
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        )}

                        {field.helperText && (
                          <span className="text-[10px] text-gray-500 block italic">
                            {field.helperText}
                          </span>
                        )}
                      </div>
                    ))}

                    <div className="pt-2.5 border-t border-gray-100 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFormPrompt(null)}
                        className="px-3.5 py-2 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition-colors cursor-pointer"
                      >
                        Kirim Formulir
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Read-Only Preview Modal when user clicks "Response Form" bubble */}
      {previewFormSubmission && (
        <div className="absolute inset-0 z-40 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-h-[88%] overflow-hidden flex flex-col border border-gray-200">
            <div className="p-3.5 border-b border-gray-100 flex items-center justify-between bg-emerald-50/60 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                    Response Form Preview
                  </h2>
                  <span className="text-[10px] text-emerald-800 font-medium block truncate">
                    {previewFormSubmission.formTitle} • #{previewFormSubmission.ticketNo}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFormSubmission(null)}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2.5 text-xs">
              {previewFormSubmission.fields.map((item, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-gray-50 border border-gray-200/80 space-y-1.5"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 block">
                    {item.label}
                  </span>
                  {item.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxImageUrl(item.imageUrl!)}
                      className="block w-full overflow-hidden rounded-lg border border-gray-200 bg-white cursor-pointer group relative"
                      title="Klik untuk memperbesar gambar"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.imageUrl}
                        alt={item.value}
                        className="max-h-48 w-full object-cover group-hover:opacity-95 transition-opacity"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        <span>Perbesar</span>
                      </span>
                    </button>
                  )}
                  <p className="text-xs font-medium text-gray-900 whitespace-pre-wrap break-words">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-gray-100 flex justify-end bg-gray-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewFormSubmission(null)}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-2xs transition-colors cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox when user clicks an uploaded image preview */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4 select-none animate-in fade-in duration-150"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[88vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImageUrl(null)}
              className="absolute -top-10 right-0 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
              title="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImageUrl}
              alt="Pratinjau Gambar"
              className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl border border-white/10"
            />
          </div>
        </div>
      )}
    </div>
  );
}
