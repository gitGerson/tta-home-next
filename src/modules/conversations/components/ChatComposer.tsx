"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { useEditor, EditorContent } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Mention from "@tiptap/extension-mention";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Code,
  Link2,
  Image as ImageIcon,
  Paperclip,
  SendHorizontal,
  X,
  FileText,
  Loader2,
  Lock,
  MessageSquareText,
} from "lucide-react";
import { listActiveCannedResponsesAction } from "@/modules/canned-responses/actions";
import type { CannedResponseDTO } from "@/modules/canned-responses/types";
import { realtimeClient } from "@/realtime/client";
import { SendFormModal } from "@/modules/forms/components/SendFormModal";

export interface ChatAttachmentDTO {
  url: string;
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  isImage?: boolean;
}

export interface MentionUserDTO {
  id: number | string;
  name: string;
  displayName?: string | null;
  username: string;
  profilePicture?: string | null;
  initials?: string;
}

export interface ChatComposerProps {
  onSendMessage: (payload: {
    content: string;
    mediaUrl?: string | null;
    attachments?: ChatAttachmentDTO[];
    metadata?: Record<string, unknown> | null;
  }) => Promise<void>;
  mentionCandidates?: MentionUserDTO[];
  disabled?: boolean;
  disabledReason?: string;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const CustomMention = Mention.extend({
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-id"),
        renderHTML: (attributes) => {
          if (!attributes.id) return {};
          return { "data-id": attributes.id };
        },
      },
      label: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-label"),
        renderHTML: (attributes) => {
          if (!attributes.label) return {};
          return { "data-label": attributes.label };
        },
      },
      username: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-username"),
        renderHTML: (attributes) => {
          if (!attributes.username) return {};
          return { "data-username": attributes.username };
        },
      },
    };
  },
}).configure({
  HTMLAttributes: {
    class:
      "inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md text-[11.5px] font-semibold bg-emerald-50 text-[#15803d] border border-emerald-200/90 align-baseline select-none shadow-2xs",
  },
  renderHTML({ options, node }) {
    const label = node.attrs.label || node.attrs.username || node.attrs.id || "";
    return [
      "span",
      {
        "data-type": "mention",
        "data-id": String(node.attrs.id || ""),
        "data-label": String(label),
        "data-username": String(node.attrs.username || ""),
        class: options.HTMLAttributes.class,
      },
      `@${label}`,
    ];
  },
  renderText({ node }) {
    return `@${node.attrs.label || node.attrs.username || node.attrs.id}`;
  },
});

export function ChatComposer({
  onSendMessage,
  mentionCandidates = [],
  disabled = false,
  disabledReason,
}: ChatComposerProps) {
  const [attachments, setAttachments] = useState<ChatAttachmentDTO[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState<{ id: string; name: string }[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Mention autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  // Canned response autocomplete state (triggered by '/')
  const [cannedResponses, setCannedResponses] = useState<CannedResponseDTO[]>([]);
  const [cannedQuery, setCannedQuery] = useState<string | null>(null);
  const [cannedIndex, setCannedIndex] = useState(0);

  // Send Form modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    listActiveCannedResponsesAction().then((res) => {
      if (!ignore && res.success && res.data) {
        setCannedResponses(res.data);
      }
    });

    const unsubscribe = realtimeClient.subscribe<{ id: string; shortcut?: string }>(
      "canned_responses:list",
      (event) => {
        if (event.type === "canned_response.created" && event.payload) {
          const item = event.payload as unknown as CannedResponseDTO;
          if (item.isActive) {
            setCannedResponses((prev) => {
              const exists = prev.some((c) => c.id === item.id);
              if (exists) return prev.map((c) => (c.id === item.id ? item : c));
              return [...prev, item].sort((a, b) => a.shortcut.localeCompare(b.shortcut));
            });
          }
        } else if (event.type === "canned_response.updated" && event.payload) {
          const item = event.payload as unknown as CannedResponseDTO;
          setCannedResponses((prev) => {
            if (!item.isActive) {
              return prev.filter((c) => c.id !== item.id);
            }
            const exists = prev.some((c) => c.id === item.id);
            if (exists) {
              return prev.map((c) => (c.id === item.id ? item : c));
            }
            return [...prev, item].sort((a, b) => a.shortcut.localeCompare(b.shortcut));
          });
        } else if (event.type === "canned_response.deleted" && event.payload) {
          const { id } = event.payload;
          setCannedResponses((prev) => prev.filter((c) => c.id !== id));
        }
      }
    );

    return () => {
      ignore = true;
      unsubscribe();
    };
  }, []);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Upload helper using /api/conversations/upload
  const uploadFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      alert(`File "${file.name}" exceeds the 10 MB limit.`);
      return;
    }

    const uploadId = `upload_${file.name.replace(/[^a-zA-Z0-9]/g, "")}_${file.size}_${file.lastModified}`;
    setUploadingFiles((prev) => [...prev, { id: uploadId, name: file.name }]);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/conversations/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to upload file");
      }

      const uploaded = json.data as ChatAttachmentDTO;
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err: unknown) {
      console.error("File upload error:", err);
      const msg = err instanceof Error ? err.message : "Upload failed";
      alert(`Failed to upload ${file.name}: ${msg}`);
    } finally {
      setUploadingFiles((prev) => prev.filter((item) => item.id !== uploadId));
    }
  };

  // TipTap editor setup
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        bulletList: false,
        orderedList: false,
        heading: false,
        codeBlock: false,
        blockquote: false,
      }),
      Placeholder.configure({
        placeholder: "Type a reply... (Press Enter to send, Shift+Enter for new line)",
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      CustomMention,
    ],
    editorProps: {
      attributes: {
        class:
          "tiptap tiptap-content max-w-none focus:outline-none min-h-[38px] sm:min-h-[42px] max-h-[160px] overflow-y-auto px-1 py-1 text-sm text-gray-800 leading-relaxed scrollbar-thin",
      },
      handleDOMEvents: {
        paste: (_view, event) => {
          const items = event.clipboardData?.items;
          if (!items) return false;

          let handled = false;
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith("image/")) {
              const file = item.getAsFile();
              if (file) {
                event.preventDefault();
                handled = true;
                const namedFile =
                  file.name === "image.png" || !file.name
                    ? new File([file], `screenshot_${file.size}.png`, { type: file.type })
                    : file;
                void uploadFile(namedFile);
              }
            }
          }
          return handled;
        },
        keydown: (_view, event) => {
          const { query: mQuery, candidates: mCandidates, index: mIndex, selectMention } =
            mentionStateRef.current;
          const { query: cQuery, candidates: cCandidates, index: cIndex, selectCanned } =
            cannedStateRef.current;

          // When canned responses autocomplete popup is open
          if (cQuery !== null && cCandidates.length > 0) {
            if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
              event.preventDefault();
              event.stopPropagation();
              const chosen = cCandidates[cIndex] || cCandidates[0];
              if (chosen) selectCanned(chosen);
              return true;
            }

            if (event.key === "ArrowDown") {
              event.preventDefault();
              event.stopPropagation();
              setCannedIndex((prev) => (prev + 1) % cCandidates.length);
              return true;
            }

            if (event.key === "ArrowUp") {
              event.preventDefault();
              event.stopPropagation();
              setCannedIndex((prev) => (prev - 1 + cCandidates.length) % cCandidates.length);
              return true;
            }

            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setCannedQuery(null);
              return true;
            }
          }

          // When mention autocomplete popup is open
          if (mQuery !== null && mCandidates.length > 0) {
            if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
              event.preventDefault();
              event.stopPropagation();
              const chosen = mCandidates[mIndex] || mCandidates[0];
              if (chosen) selectMention(chosen);
              return true;
            }

            if (event.key === "ArrowDown") {
              event.preventDefault();
              event.stopPropagation();
              setMentionIndex((prev) => (prev + 1) % mCandidates.length);
              return true;
            }

            if (event.key === "ArrowUp") {
              event.preventDefault();
              event.stopPropagation();
              setMentionIndex((prev) => (prev - 1 + mCandidates.length) % mCandidates.length);
              return true;
            }

            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setMentionQuery(null);
              return true;
            }
          }

          // Enter without Shift -> Submit (only when autocomplete is not active)
          if (event.key === "Enter" && !event.shiftKey) {
            if (mQuery !== null || cQuery !== null) return false;
            event.preventDefault();
            handleSendRef.current();
            return true;
          }
          return false;
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      const { state } = ed;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(Math.max(0, from - 40), from, "\n", "\0");

      // Check Mention (@...)
      const matchMention = textBefore.match(/@([a-zA-Z0-9_.-]*)$/);
      if (matchMention) {
        setMentionQuery(matchMention[1].toLowerCase());
        setMentionIndex(0);
        setCannedQuery(null);
        return;
      } else {
        setMentionQuery(null);
      }

      // Check Canned Response (/...)
      const matchSlash = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
      if (matchSlash) {
        setCannedQuery(matchSlash[1].toLowerCase());
        setCannedIndex(0);
      } else {
        setCannedQuery(null);
      }
    },
  });

  const handleSelectMention = React.useCallback(
    (user: MentionUserDTO) => {
      if (!editor) return;

      const { state } = editor;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(Math.max(0, from - 20), from, "\n", "\0");
      const match = textBefore.match(/@([a-zA-Z0-9_.-]*)$/);

      const displayName = user.displayName || user.name || user.username;

      if (match) {
        const matchLength = match[0].length;
        editor
          .chain()
          .focus()
          .deleteRange({ from: from - matchLength, to: from })
          .insertContent([
            {
              type: "mention",
              attrs: {
                id: String(user.id),
                label: displayName,
                username: user.username,
              },
            },
            {
              type: "text",
              text: " ",
            },
          ])
          .run();
      }

      setMentionQuery(null);
    },
    [editor]
  );

  const filteredCandidates = React.useMemo(() => {
    if (mentionQuery === null) return [];
    const query = mentionQuery.toLowerCase();
    return mentionCandidates
      .filter((u) => u.username.toLowerCase().includes(query) || u.name.toLowerCase().includes(query))
      .slice(0, 6);
  }, [mentionQuery, mentionCandidates]);

  const activeMentionIndex =
    filteredCandidates.length > 0 && mentionIndex >= filteredCandidates.length
      ? 0
      : mentionIndex;

  const mentionStateRef = useRef({
    query: mentionQuery,
    candidates: filteredCandidates,
    index: activeMentionIndex,
    selectMention: handleSelectMention,
  });

  useEffect(() => {
    mentionStateRef.current = {
      query: mentionQuery,
      candidates: filteredCandidates,
      index: activeMentionIndex,
      selectMention: handleSelectMention,
    };
  }, [mentionQuery, filteredCandidates, activeMentionIndex, handleSelectMention]);

  const handleSelectCanned = React.useCallback(
    (canned: CannedResponseDTO) => {
      if (!editor) return;

      const { state } = editor;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(Math.max(0, from - 40), from, "\n", "\0");
      const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);

      if (match) {
        const fullMatch = match[0];
        const matchLength = fullMatch.startsWith(" ") ? fullMatch.length - 1 : fullMatch.length;
        editor
          .chain()
          .focus()
          .deleteRange({ from: from - matchLength, to: from })
          .insertContent(canned.content)
          .run();
      } else {
        editor.chain().focus().insertContent(canned.content).run();
      }

      setCannedQuery(null);
    },
    [editor]
  );

  const filteredCanned = React.useMemo(() => {
    if (cannedQuery === null) return [];
    const query = cannedQuery.toLowerCase();
    return cannedResponses
      .filter(
        (c) =>
          c.shortcut.toLowerCase().includes(query) ||
          c.title.toLowerCase().includes(query)
      )
      .slice(0, 6);
  }, [cannedQuery, cannedResponses]);

  const activeCannedIndex =
    filteredCanned.length > 0 && cannedIndex >= filteredCanned.length
      ? 0
      : cannedIndex;

  const cannedStateRef = useRef({
    query: cannedQuery,
    candidates: filteredCanned,
    index: activeCannedIndex,
    selectCanned: handleSelectCanned,
  });

  useEffect(() => {
    cannedStateRef.current = {
      query: cannedQuery,
      candidates: filteredCanned,
      index: activeCannedIndex,
      selectCanned: handleSelectCanned,
    };
  }, [cannedQuery, filteredCanned, activeCannedIndex, handleSelectCanned]);

  const handleSendRef = useRef<() => void>(() => {});

  const handleSend = async () => {
    if (!editor || isSubmitting || disabled || uploadingFiles.length > 0) return;

    const plainText = editor.getText().trim();
    const hasAttachments = attachments.length > 0;

    if (!plainText && !hasAttachments) return;

    const html = editor.getHTML();
    const content = plainText ? (html === "<p></p>" ? "" : html) : "";

    setIsSubmitting(true);
    try {
      const imageAttachment = attachments.find((a) => a.isImage);
      await onSendMessage({
        content,
        mediaUrl: imageAttachment ? imageAttachment.url : null,
        attachments: hasAttachments ? attachments : undefined,
      });

      editor.commands.clearContent();
      setAttachments([]);
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    handleSendRef.current = handleSend;
  });

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const isEditorEmpty = !editor || editor.isEmpty;
  const canSubmit =
    (!isEditorEmpty || attachments.length > 0) &&
    !isSubmitting &&
    !disabled &&
    uploadingFiles.length === 0;

  if (disabled) {
    return (
      <div className="p-3 bg-gray-50 border-t border-gray-200 flex items-center justify-center gap-2 text-xs text-gray-500 shrink-0">
        <Lock className="w-3.5 h-3.5 text-gray-400" />
        <span>
          {disabledReason || "This conversation has been resolved and is closed for new replies."}
        </span>
      </div>
    );
  }

  return (
    <div className="p-2 sm:p-3 bg-[#f8fafc] border-t border-gray-100 flex flex-col gap-1.5 shrink-0">
      {/* Canned Response Autocomplete Dropdown (Triggered by '/') */}
      {cannedQuery !== null && filteredCanned.length > 0 && (
        <div className="relative z-30">
          <div className="absolute bottom-2 left-2 w-84 bg-white rounded-2xl shadow-xl border border-gray-200/90 py-1.5 max-h-64 overflow-y-auto scrollbar-thin">
            <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              <span className="flex items-center gap-1.5 text-emerald-800">
                <MessageSquareText className="w-3 h-3 text-emerald-600" />
                <span>Template Responses</span>
              </span>
              <span className="text-[9px] font-medium lowercase bg-gray-100 px-1.5 py-0.5 rounded text-gray-500">
                press tab ⇥
              </span>
            </div>
            {filteredCanned.map((canned, i) => (
              <button
                key={canned.id}
                type="button"
                onMouseEnter={() => setCannedIndex(i)}
                onClick={() => handleSelectCanned(canned)}
                className={`w-full text-left px-3.5 py-2 flex flex-col gap-0.5 transition-colors cursor-pointer border-b border-gray-50 last:border-b-0 ${
                  i === cannedIndex
                    ? "bg-emerald-50/80 text-emerald-950"
                    : "hover:bg-gray-50 text-gray-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-100/70 px-1.5 py-0.5 rounded">
                      /{canned.shortcut}
                    </span>
                    <span className="text-xs font-semibold truncate leading-tight text-gray-900">
                      {canned.title}
                    </span>
                  </div>
                  <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 uppercase shrink-0">
                    {canned.category}
                  </span>
                </div>
                <p className="text-[11px] text-gray-500 truncate leading-snug pl-0.5">
                  {canned.content}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Mention Autocomplete Dropdown */}
      {mentionQuery !== null && filteredCandidates.length > 0 && (
        <div className="relative z-30">
          <div className="absolute bottom-2 left-2 w-72 bg-white rounded-2xl shadow-xl border border-gray-100 py-1.5 max-h-56 overflow-y-auto scrollbar-thin">
            <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              <span>Mention Member</span>
              <span className="text-[9px] font-medium lowercase bg-gray-100 px-1.5 py-0.5 rounded text-gray-500">
                press tab ⇥
              </span>
            </div>
            {filteredCandidates.map((user, i) => (
              <button
                key={user.id}
                type="button"
                onMouseEnter={() => setMentionIndex(i)}
                onClick={() => handleSelectMention(user)}
                className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                  i === mentionIndex
                    ? "bg-emerald-50 text-[#15803d]"
                    : "hover:bg-gray-50 text-gray-800"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.profilePicture ? (
                    <Image
                      src={user.profilePicture}
                      alt={user.name}
                      width={24}
                      height={24}
                      unoptimized
                      className="w-6 h-6 rounded-full object-cover border border-gray-100 shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-emerald-100 text-[#15803d] font-bold text-[10px] flex items-center justify-center shrink-0 uppercase">
                      {user.initials || user.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate leading-tight">{user.displayName || user.name}</p>
                    <p className="text-[11px] text-gray-400 truncate">@{user.username}</p>
                  </div>
                </div>
                {i === mentionIndex && (
                  <span className="text-[10px] font-semibold bg-emerald-100/90 text-emerald-800 px-1.5 py-0.5 rounded text-xs shrink-0 shadow-2xs">
                    Tab ↵
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modern Floating Bubble Input Card */}
      <div className="relative bg-white rounded-2xl border border-gray-200/90 shadow-2xs focus-within:border-emerald-600/40 focus-within:ring-1 focus-within:ring-emerald-600/20 transition-all overflow-hidden flex flex-col p-2.5">
        {/* TipTap Light-Themed Floating Bubble Menu (appears upon text selection) */}
        {editor && (
          <BubbleMenu
            editor={editor}
            className="flex items-center gap-0.5 bg-white/95 text-gray-800 backdrop-blur-md rounded-2xl px-1.5 py-1 shadow-xl border border-gray-200/90 text-xs z-50 animate-fadeIn"
          >
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("bold") ? "bg-emerald-50 text-emerald-700 font-bold" : "text-gray-600"
              }`}
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("italic") ? "bg-emerald-50 text-emerald-700 font-bold" : "text-gray-600"
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("underline")
                  ? "bg-emerald-50 text-emerald-700 font-bold"
                  : "text-gray-600"
              }`}
              title="Underline"
            >
              <UnderlineIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("strike")
                  ? "bg-emerald-50 text-emerald-700 font-bold"
                  : "text-gray-600"
              }`}
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleCode().run()}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("code") ? "bg-emerald-50 text-emerald-700 font-bold" : "text-gray-600"
              }`}
              title="Inline Code"
            >
              <Code className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const prev = editor.getAttributes("link").href;
                const url = window.prompt("Enter link URL:", prev || "https://");
                if (url) {
                  editor.chain().focus().setLink({ href: url }).run();
                } else if (url === "") {
                  editor.chain().focus().unsetLink().run();
                }
              }}
              className={`p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer ${
                editor.isActive("link") ? "bg-emerald-50 text-emerald-700 font-bold" : "text-gray-600"
              }`}
              title="Link"
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
          </BubbleMenu>
        )}

        {/* Draft Attachments Preview Chips */}
        {(attachments.length > 0 || uploadingFiles.length > 0) && (
          <div className="flex flex-wrap gap-2 mb-2 pb-2 border-b border-gray-100">
            {uploadingFiles.map((up) => (
              <div
                key={up.id}
                className="flex items-center gap-2 px-2.5 py-1.5 bg-emerald-50/60 border border-dashed border-emerald-300 rounded-xl text-xs text-emerald-700 animate-pulse"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="truncate max-w-[130px]">{up.name}</span>
              </div>
            ))}

            {attachments.map((att, i) => (
              <div
                key={i}
                className="relative group/chip flex items-center gap-2 px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 shadow-2xs"
              >
                {att.isImage ? (
                  <Image
                    src={att.url}
                    alt={att.fileName}
                    width={20}
                    height={20}
                    unoptimized
                    className="w-5 h-5 rounded-xs object-cover"
                  />
                ) : (
                  <FileText className="w-4 h-4 text-emerald-600" />
                )}
                <span className="truncate max-w-[120px] font-medium">{att.fileName}</span>
                {att.fileSize ? (
                  <span className="text-[10px] text-gray-400">{formatFileSize(att.fileSize)}</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeAttachment(i)}
                  className="p-0.5 text-gray-400 hover:text-red-500 rounded-full cursor-pointer ml-1"
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TipTap Editor Content */}
        <div className="min-h-[38px] sm:min-h-[42px] px-1 [&_.tiptap_p.is-editor-empty:first-child::before]:content-['Type_a_reply...'] sm:[&_.tiptap_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] [&_.tiptap_p.is-editor-empty:first-child::before]:text-gray-400 [&_.tiptap_p.is-editor-empty:first-child::before]:float-left [&_.tiptap_p.is-editor-empty:first-child::before]:h-0 [&_.tiptap_p.is-editor-empty:first-child::before]:pointer-events-none">
          <EditorContent editor={editor} />
        </div>

        {/* Bottom Toolbar & Send Button Row */}
        <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-gray-50">
          <div className="flex items-center gap-1 text-gray-400">
            {/* Image Upload Button */}
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors cursor-pointer"
              title="Upload image (or paste screenshot directly)"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadFile(file);
                e.target.value = "";
              }}
            />

            {/* File Attachment Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors cursor-pointer"
              title="Attach document (max. 10 MB)"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadFile(file);
                e.target.value = "";
              }}
            />

            {/* Send Form Request Button */}
            <button
              type="button"
              onClick={() => setIsFormModalOpen(true)}
              className="p-1.5 hover:bg-emerald-50 hover:text-emerald-700 text-gray-500 rounded-lg transition-colors cursor-pointer flex items-center gap-1 text-xs"
              title="Send customer intake form"
            >
              <FileText className="w-4 h-4 text-emerald-600" />
              <span className="hidden sm:inline font-medium text-[11px] text-emerald-800">Send Form</span>
            </button>

            <span className="text-[11px] text-gray-400 hidden sm:inline ml-1 select-none">
              Select text for format menu • Max. 10 MB
            </span>
          </div>

          {/* Circular Emerald Send Button */}
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!canSubmit}
            className="w-8 h-8 rounded-full bg-[#15803d] hover:bg-[#166534] active:scale-95 disabled:opacity-30 disabled:pointer-events-none text-white transition-all flex items-center justify-center shadow-xs cursor-pointer shrink-0"
            title="Send message (Enter)"
            aria-label="Send message"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <SendHorizontal className="w-3.5 h-3.5 -ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Caption under editor */}
      <p className="text-[10.5px] text-gray-400 pl-2 select-none hidden sm:block">
        Use <span className="font-semibold text-emerald-600">@</span> to mention •{" "}
        <span className="font-semibold text-gray-500">Enter</span> to send •{" "}
        <span className="font-semibold text-gray-500">Shift+Enter</span> for new line
      </p>

      {/* Send Form Modal */}
      <SendFormModal
        open={isFormModalOpen}
        onOpenChange={setIsFormModalOpen}
        onSendForm={async (template, customMessage) => {
          await onSendMessage({
            content: customMessage || `Mohon kesediaan untuk melengkapi formulir "${template.title}" berikut:`,
            metadata: {
              type: "FORM_REQUEST",
              formTemplateId: template.id,
              formCode: template.code,
              formTitle: template.title,
              formCategory: template.category,
            },
          });
        }}
      />
    </div>
  );
}
