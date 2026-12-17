"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  GitBranch,
  List,
  MessageSquare,
  MousePointerClick,
  Play,
  Repeat,
  Search,
  X,
} from "lucide-react";
import type { CustomFlowNode, FlowNodeType } from "../../types";
import { searchFlowNodes } from "../../utils/node-search";

interface NodeSearchControlProps {
  nodes: CustomFlowNode[];
  onSelectNode: (node: CustomFlowNode) => void;
}

const TYPE_META: Record<
  FlowNodeType,
  { label: string; icon: typeof MessageSquare; badgeClass: string }
> = {
  start: {
    label: "Start",
    icon: Play,
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  text: {
    label: "Text",
    icon: MessageSquare,
    badgeClass: "bg-neutral-100 text-neutral-700",
  },
  button: {
    label: "Button",
    icon: MousePointerClick,
    badgeClass: "bg-emerald-50 text-emerald-700",
  },
  list: {
    label: "List",
    icon: List,
    badgeClass: "bg-purple-50 text-purple-700",
  },
  form: {
    label: "Form",
    icon: FileText,
    badgeClass: "bg-amber-50 text-amber-800",
  },
  branch: {
    label: "Branch",
    icon: GitBranch,
    badgeClass: "bg-sky-50 text-sky-700",
  },
  reuse: {
    label: "Reuse",
    icon: Repeat,
    badgeClass: "bg-blue-50 text-blue-700",
  },
};

export function NodeSearchControl({ nodes, onSelectNode }: NodeSearchControlProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const matches = useMemo(() => searchFlowNodes(nodes, query, 15), [nodes, query]);

  // Global Ctrl+K / Cmd+K shortcut to focus node search
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const handlePick = (node: CustomFlowNode) => {
    onSelectNode(node);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "Enter")) {
      setIsOpen(true);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (matches.length > 0 ? (prev + 1) % matches.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = matches[activeIndex] || matches[0];
      if (target) {
        handlePick(target.node);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative w-64 sm:w-72">
      <div className="flex items-center h-8 px-2.5 gap-1.5 rounded-xl bg-white/95 backdrop-blur-xs border border-neutral-200/90 shadow-xs focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-500/15 transition-all">
        <Search size={13} className="text-neutral-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search nodes... (Ctrl+K)"
          aria-label="Search chatbot nodes"
          className="w-full min-w-0 bg-transparent text-xs text-neutral-800 placeholder:text-neutral-400 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
              inputRef.current?.focus();
            }}
            aria-label="Clear node search"
            className="p-0.5 rounded text-neutral-400 hover:text-neutral-700 cursor-pointer shrink-0"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-neutral-200/90 rounded-xl shadow-lg overflow-hidden z-40">
          <div className="max-h-72 overflow-y-auto py-1">
            {matches.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-neutral-400">
                No matching nodes found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              matches.map((m, idx) => {
                const nodeType = (m.node.type || "text") as FlowNodeType;
                const meta = TYPE_META[nodeType] || TYPE_META.text;
                const Icon = meta.icon;
                const isActive = idx === activeIndex;

                return (
                  <button
                    key={m.node.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handlePick(m.node)}
                    className={`w-full px-2.5 py-2 text-left flex items-start gap-2 transition-colors cursor-pointer ${
                      isActive ? "bg-emerald-50/90" : "hover:bg-neutral-50"
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${meta.badgeClass}`}
                    >
                      <Icon size={11} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-800 truncate">
                          {m.node.data?.title || meta.label}
                        </span>
                        <span className="text-[10px] font-medium text-neutral-400 shrink-0">
                          {query.trim() ? m.matchedIn : meta.label}
                        </span>
                      </div>
                      {m.preview && (
                        <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                          {m.preview}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
          {matches.length > 0 && (
            <div className="px-2.5 py-1.5 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between text-[10px] text-neutral-400">
              <span>↑↓ navigate • Enter jump</span>
              <span>{matches.length} shown</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
