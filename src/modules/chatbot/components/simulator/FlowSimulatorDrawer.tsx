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
} from "lucide-react";
import type { CustomFlowNode, FlowButtonOption, FlowListOption } from "../../types";
import type { Edge } from "@xyflow/react";

interface FlowSimulatorDrawerProps {
  open: boolean;
  onClose: () => void;
  nodes: CustomFlowNode[];
  edges: Edge[];
}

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
}: FlowSimulatorDrawerProps) {
  const [messages, setMessages] = useState<SimMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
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
    }
  }, [open, resetSimulation]);

  useEffect(() => {
    scrollToBottom(true);
  }, [messages, scrollToBottom]);

  const handleUserChoice = (
    messageId: string,
    optionLabel: string,
    sourceNodeId: string,
    sourceHandleId?: string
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

      {/* Main Content Area / Chat Stream */}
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
                <div className="p-3 rounded-2xl rounded-tr-xs bg-[#15803d] text-white text-xs sm:text-[13px] leading-relaxed shadow-2xs break-words">
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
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
              <div className="p-3 rounded-2xl rounded-tl-xs bg-white text-gray-800 border border-gray-200/80 text-xs sm:text-[13px] leading-relaxed shadow-2xs w-full break-words space-y-2">
                {/* Media Image */}
                {m.mediaUrl && (
                  <div className="overflow-hidden rounded-xl border border-black/10 max-w-[280px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.mediaUrl}
                      alt="Media Lampiran"
                      className="max-h-56 w-full rounded-xl object-cover"
                    />
                  </div>
                )}

                {/* Text Content */}
                {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}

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
                        onClick={() =>
                          handleUserChoice(
                            m.id,
                            `[Submit Formulir: ${m.formTitle}]`,
                            m.nodeId || currentNodeId || ""
                          )
                        }
                        className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Isi Formulir (Simulasi Submit)</span>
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
    </div>
  );
}
