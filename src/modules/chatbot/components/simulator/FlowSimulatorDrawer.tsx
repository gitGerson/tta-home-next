"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Box, Flex, Text, Button, Badge, IconButton } from "@radix-ui/themes";
import { X, RotateCcw, Bot, User, CheckCircle2, UserCheck, Play } from "lucide-react";
import type { CustomFlowNode } from "../../types";
import type { Edge } from "@xyflow/react";

interface FlowSimulatorDrawerProps {
  open: boolean;
  onClose: () => void;
  nodes: CustomFlowNode[];
  edges: Edge[];
}

interface SimMessage {
  id: string;
  sender: "BOT" | "USER" | "SYSTEM";
  text: string;
  buttons?: Array<{ id: string; label: string }>;
  listItems?: Array<{ id: string; label: string }>;
  isAction?: boolean;
}

export function FlowSimulatorDrawer({
  open,
  onClose,
  nodes,
  edges,
}: FlowSimulatorDrawerProps) {
  const [messages, setMessages] = useState<SimMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const msgCounter = useRef(0);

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
          text: "No Start node found in conversation graph.",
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
          text: "Conversation started. Start node is not connected to any step.",
        },
      ]);
      return;
    }

    const initialMessages: SimMessage[] = [
      {
        id: nextId("m_sys_start"),
        sender: "SYSTEM",
        text: "⚡ Chatbot interactive simulation started.",
      },
    ];

    const firstNode = nodes.find((n) => n.id === firstEdge.target);
    if (firstNode) {
      initialMessages.push({
        id: nextId(`m_${firstNode.id}`),
        sender: "BOT",
        text: firstNode.data.text || `[${firstNode.data.title}]`,
        buttons: firstNode.data.buttons,
        listItems: firstNode.data.listItems,
      });
      setCurrentNodeId(firstNode.id);
    }

    setMessages(initialMessages);
  }, [nodes, edges, nextId]);

  useEffect(() => {
    if (open) {
      resetSimulation();
    }
  }, [open, resetSimulation]);

  const handleUserChoice = (optionLabel: string, sourceHandleId?: string) => {
    if (!currentNodeId) return;

    // 1. Add user message
    const userMsg: SimMessage = {
      id: nextId("u"),
      sender: "USER",
      text: optionLabel,
    };

    // 2. Find outgoing edge from currentNodeId
    const matchingEdge = edges.find((e) => {
      if (e.source !== currentNodeId) return false;
      if (sourceHandleId && e.sourceHandle) {
        return e.sourceHandle === sourceHandleId;
      }
      return true;
    });

    if (!matchingEdge) {
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: nextId("sys_nomatch"),
          sender: "SYSTEM",
          text: `No matching path connected from option "${optionLabel}".`,
        },
      ]);
      return;
    }

    const nextNode = nodes.find((n) => n.id === matchingEdge.target);
    if (!nextNode) {
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: nextId("sys_notarget"),
          sender: "SYSTEM",
          text: "Target node was not found.",
        },
      ]);
      return;
    }

    let targetNode = nextNode;
    const reuseLogs: SimMessage[] = [];
    if (targetNode.type === "reuse" && targetNode.data.reuseTargetNodeId) {
      const resolved = nodes.find((n) => n.id === targetNode.data.reuseTargetNodeId);
      if (resolved) {
        targetNode = resolved;
        reuseLogs.push({
          id: nextId("sys_reuse"),
          sender: "SYSTEM",
          text: `⤷ Jumped to reused bot response: "${targetNode.data.title || targetNode.id}"`,
        });
      }
    }

    const nextBotMsg: SimMessage = {
      id: nextId(`m_${targetNode.id}`),
      sender: "BOT",
      text: targetNode.data.text || `[${targetNode.data.title}]`,
      buttons: targetNode.data.buttons,
      listItems: targetNode.data.listItems,
    };

    const actionMsgs: SimMessage[] = [];
    if (targetNode.data.action === "ASSIGN") {
      actionMsgs.push({
        id: nextId("act_assign"),
        sender: "SYSTEM",
        text: `🎯 Handover Action Triggered: Routing to Live Agent (${targetNode.data.specialization || "Default"} specialization queue).`,
        isAction: true,
      });
    } else if (targetNode.data.action === "RESOLVE") {
      actionMsgs.push({
        id: nextId("act_resolve"),
        sender: "SYSTEM",
        text: "🏁 Resolve Action Triggered: Conversation ended and Qontak room closed.",
        isAction: true,
      });
    }

    setMessages((prev) => [...prev, userMsg, ...reuseLogs, nextBotMsg, ...actionMsgs]);
    setCurrentNodeId(targetNode.id);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 w-84 sm:w-96 bg-white shadow-2xl z-50 border-l border-neutral-200 flex flex-col animate-in slide-in-from-right duration-200">
      {/* Simulator Header */}
      <div className="p-3.5 border-b border-neutral-200 bg-neutral-50/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center">
            <Bot size={14} />
          </div>
          <div>
            <div className="text-xs font-bold text-neutral-900">Conversation Simulator</div>
            <div className="text-[10px] text-neutral-500">Interactive Preview</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <IconButton size="1" variant="ghost" color="gray" onClick={resetSimulation} title="Restart Simulation">
            <RotateCcw size={13} />
          </IconButton>
          <IconButton size="1" variant="ghost" color="gray" onClick={onClose}>
            <X size={14} />
          </IconButton>
        </div>
      </div>

      {/* Simulator Chat Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f8fafc]">
        {messages.map((m) => {
          if (m.sender === "SYSTEM") {
            return (
              <div
                key={m.id}
                className={`text-[10px] text-center px-3 py-1.5 rounded-lg border leading-relaxed ${
                  m.isAction
                    ? "bg-amber-50 text-amber-900 border-amber-200 font-semibold"
                    : "bg-neutral-100 text-neutral-600 border-neutral-200"
                }`}
              >
                {m.text}
              </div>
            );
          }

          if (m.sender === "USER") {
            return (
              <div key={m.id} className="flex justify-end">
                <div className="bg-emerald-700 text-white text-xs px-3 py-2 rounded-2xl rounded-tr-xs max-w-[85%] shadow-xs leading-relaxed">
                  {m.text}
                </div>
              </div>
            );
          }

          return (
            <div key={m.id} className="space-y-2">
              <div className="flex items-start gap-1.5">
                <div className="w-5 h-5 rounded-full bg-neutral-200 text-neutral-700 flex items-center justify-center text-[10px] shrink-0 mt-0.5 font-bold">
                  TT
                </div>
                <div className="bg-white border border-neutral-200 text-neutral-800 text-xs p-3 rounded-2xl rounded-tl-xs max-w-[85%] shadow-xs leading-relaxed space-y-2">
                  <p className="whitespace-pre-line">{m.text}</p>
                </div>
              </div>

              {/* Quick Reply Buttons */}
              {m.buttons && m.buttons.length > 0 && (
                <div className="pl-6 space-y-1">
                  {m.buttons.map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleUserChoice(btn.label, btn.id)}
                      className="w-full text-left text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl px-3 py-2 transition-all cursor-pointer shadow-2xs"
                    >
                      🔘 {btn.label}
                    </button>
                  ))}
                </div>
              )}

              {/* List Options */}
              {m.listItems && m.listItems.length > 0 && (
                <div className="pl-6 space-y-1">
                  {m.listItems.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleUserChoice(opt.label, opt.id)}
                      className="w-full text-left text-xs text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2 transition-all cursor-pointer shadow-2xs"
                    >
                      📋 {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Simulator Footer */}
      <div className="p-3 border-t border-neutral-200 bg-white text-center">
        <span className="text-[10px] text-neutral-400">
          Click buttons or options above to traverse the conversation graph.
        </span>
      </div>
    </div>
  );
}

