"use client";

import React, { useState, useRef, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Mention from "@tiptap/extension-mention";
import { DropdownMenu } from "@radix-ui/themes";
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
  CornerDownRight,
} from "lucide-react";
import type { ChatReplyDTO, ChatUserDTO } from "../types";
import { formatChatFileSize } from "../utils/chat-html";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_FILES = 5;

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
  addProseMirrorPlugins() {
    return [];
  },
}).configure({
  HTMLAttributes: {
    class: "chat-mention-chip",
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

interface PendingAttachment {
  id: string;
  file: File;
  previewUrl: string | null;
  isImage: boolean;
}

export interface ChatInputProps {
  onSendMessage: (payload: {
    content: string;
    files: File[];
    replyTo?: ChatReplyDTO | null;
  }) => Promise<boolean>;
  onTypingChange?: (isTyping: boolean) => void;
  replyingTo?: ChatReplyDTO | null;
  onCancelReply?: () => void;
  mentionCandidates?: ChatUserDTO[];
  placeholder?: string;
  disabled?: boolean;
}

function userLabel(user: ChatUserDTO): string {
  return user.displayName?.trim() || user.name || user.username;
}

function userInitials(user: ChatUserDTO): string {
  const parts = userLabel(user).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  onTypingChange,
  replyingTo,
  onCancelReply,
  mentionCandidates = [],
  placeholder = "Type a message...",
  disabled = false,
}) => {
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasText, setHasText] = useState(false);

  // Mention autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingLastSentRef = useRef<number>(0);

  // Clean up object URLs on unmount
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  useEffect(() => {
    return () => {
      attachmentsRef.current.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
    };
  }, []);

  const addFiles = (files: File[]) => {
    setErrorMsg(null);
    const additions: PendingAttachment[] = [];

    for (const file of files) {
      if (attachmentsRef.current.length + additions.length >= MAX_FILES) {
        setErrorMsg(`Maximum ${MAX_FILES} files per message.`);
        break;
      }
      if (file.size <= 0) {
        setErrorMsg(`File "${file.name}" is empty.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setErrorMsg(`File "${file.name}" exceeds the 10 MB limit.`);
        continue;
      }
      const isImage = file.type.startsWith("image/");
      additions.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
        isImage,
      });
    }

    if (additions.length > 0) {
      setAttachments((prev) => [...prev, ...additions]);
    }
  };

  const addFilesRef = useRef(addFiles);
  useEffect(() => {
    addFilesRef.current = addFiles;
  });

  const handleSendRef = useRef<() => void>(() => {});
  const mentionStateRef = useRef<{
    query: string | null;
    candidates: ChatUserDTO[];
    index: number;
    selectMention: (user: ChatUserDTO) => void;
  }>({
    query: null,
    candidates: [],
    index: 0,
    selectMention: () => {},
  });

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        bulletList: false,
        orderedList: false,
        heading: false,
        codeBlock: false,
        blockquote: false,
        link: {
          openOnClick: false,
          HTMLAttributes: {
            class: "chat-rich-link",
            target: "_blank",
            rel: "noopener noreferrer",
          },
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      CustomMention,
    ],
    editorProps: {
      attributes: {
        class:
          "tiptap prose prose-sm max-w-none focus:outline-none min-h-[42px] max-h-[160px] overflow-y-auto px-1 py-1 text-sm text-gray-800 leading-relaxed",
      },
      handleDOMEvents: {
        paste: (_view, event) => {
          const items = event.clipboardData?.items;
          if (!items) return false;

          const pastedImages: File[] = [];
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.type.startsWith("image/")) {
              const file = item.getAsFile();
              if (file) {
                const namedFile =
                  file.name === "image.png" || !file.name
                    ? new File([file], `screenshot_${Date.now()}.png`, {
                        type: file.type,
                      })
                    : file;
                pastedImages.push(namedFile);
              }
            }
          }

          if (pastedImages.length > 0) {
            event.preventDefault();
            addFilesRef.current(pastedImages);
            return true;
          }
          return false;
        },
        keydown: (_view, event) => {
          const { query, candidates, index, selectMention } =
            mentionStateRef.current;

          if (query !== null && candidates.length > 0) {
            if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
              event.preventDefault();
              event.stopPropagation();
              const chosen = candidates[index] || candidates[0];
              if (chosen) selectMention(chosen);
              return true;
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              event.stopPropagation();
              setMentionIndex((prev) => (prev + 1) % candidates.length);
              return true;
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              event.stopPropagation();
              setMentionIndex(
                (prev) => (prev - 1 + candidates.length) % candidates.length
              );
              return true;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setMentionQuery(null);
              return true;
            }
          }

          if (event.key === "Enter" && !event.shiftKey) {
            if (query !== null) return false;
            event.preventDefault();
            handleSendRef.current();
            return true;
          }
          return false;
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      const text = ed.getText().trim();
      setHasText(text.length > 0);

      // Typing ping throttle
      if (onTypingChange) {
        const now = Date.now();
        if (text.length > 0 && now - typingLastSentRef.current > 1800) {
          typingLastSentRef.current = now;
          onTypingChange(true);
        }
        if (typingStopRef.current) clearTimeout(typingStopRef.current);
        typingStopRef.current = setTimeout(() => {
          typingLastSentRef.current = 0;
          onTypingChange(false);
        }, 2000);
      }

      // Check for @mention trigger
      const { state } = ed;
      const { from } = state.selection;
      const textBefore = state.doc.textBetween(
        Math.max(0, from - 24),
        from,
        "\n",
        "\0"
      );
      const match = textBefore.match(/@([a-zA-Z0-9_.-]*)$/);
      if (match) {
        setMentionQuery(match[1].toLowerCase());
        setMentionIndex(0);
      } else {
        setMentionQuery(null);
      }
    },
  });

  const handleSelectMention = (user: ChatUserDTO) => {
    if (!editor) return;

    const { state } = editor;
    const { from } = state.selection;
    const textBefore = state.doc.textBetween(
      Math.max(0, from - 24),
      from,
      "\n",
      "\0"
    );
    const match = textBefore.match(/@([a-zA-Z0-9_.-]*)$/);

    if (match) {
      editor
        .chain()
        .focus()
        .deleteRange({ from: from - match[0].length, to: from })
        .insertContent([
          {
            type: "mention",
            attrs: {
              id: String(user.id),
              label: userLabel(user),
              username: user.username,
            },
          },
          { type: "text", text: " " },
        ])
        .run();
    }

    setMentionQuery(null);
  };

  const filteredCandidates =
    mentionQuery !== null
      ? mentionCandidates
          .filter((u) => {
            const q = mentionQuery.toLowerCase();
            return (
              u.username.toLowerCase().includes(q) ||
              userLabel(u).toLowerCase().includes(q)
            );
          })
          .slice(0, 6)
      : [];

  useEffect(() => {
    mentionStateRef.current = {
      query: mentionQuery,
      candidates: filteredCandidates,
      index: mentionIndex,
      selectMention: handleSelectMention,
    };
  });

  useEffect(() => {
    if (replyingTo && editor) {
      editor.commands.focus("end");
    }
  }, [replyingTo, editor]);

  const handleSend = async () => {
    if (!editor || isSubmitting || disabled) return;

    const plainText = editor.getText().trim();
    const hasFiles = attachments.length > 0;
    if (!plainText && !hasFiles) return;

    const html = editor.getHTML();
    const content = plainText ? (html === "<p></p>" ? "" : html) : "";

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const ok = await onSendMessage({
        content,
        files: attachments.map((a) => a.file),
        replyTo: replyingTo || null,
      });

      if (ok) {
        editor.commands.clearContent();
        setHasText(false);
        attachments.forEach((a) => {
          if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
        });
        setAttachments([]);
        if (typingStopRef.current) clearTimeout(typingStopRef.current);
        typingLastSentRef.current = 0;
        if (onTypingChange) onTypingChange(false);
        if (onCancelReply) onCancelReply();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    handleSendRef.current = () => {
      void handleSend();
    };
  });

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const canSubmit = (hasText || attachments.length > 0) && !isSubmitting && !disabled;

  return (
    <div
      style={{
        padding: "8px 12px 12px",
        backgroundColor: "transparent",
        display: "flex",
        flexDirection: "column",
        gap: "6px",
        flexShrink: 0,
      }}
    >
      {/* Mention Autocomplete Dropdown */}
      {mentionQuery !== null && filteredCandidates.length > 0 && (
        <div style={{ position: "relative", zIndex: 30 }}>
          <div
            style={{
              position: "absolute",
              bottom: "6px",
              left: "4px",
              width: "280px",
              maxWidth: "calc(100vw - 32px)",
              backgroundColor: "var(--color-surface)",
              borderRadius: "14px",
              border: "1px solid var(--gray-a4)",
              boxShadow: "0 12px 28px rgba(0, 0, 0, 0.14)",
              padding: "4px 0",
              maxHeight: "220px",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                padding: "6px 12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--gray-a2)",
                fontSize: "10px",
                fontWeight: 600,
                color: "var(--gray-10)",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              <span>Mention User</span>
              <span
                style={{
                  fontSize: "9px",
                  textTransform: "lowercase",
                  backgroundColor: "var(--gray-a3)",
                  padding: "2px 6px",
                  borderRadius: "4px",
                  fontWeight: 500,
                }}
              >
                press tab ⇥
              </span>
            </div>
            {filteredCandidates.map((user, i) => {
              const active = i === mentionIndex;
              return (
                <button
                  key={user.id}
                  type="button"
                  onMouseEnter={() => setMentionIndex(i)}
                  onClick={() => handleSelectMention(user)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    border: "none",
                    cursor: "pointer",
                    backgroundColor: active ? "var(--jade-a3)" : "transparent",
                    color: active ? "var(--jade-11)" : "var(--gray-12)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "24px",
                        height: "24px",
                        borderRadius: "9999px",
                        backgroundColor: "var(--jade-a4)",
                        color: "var(--jade-11)",
                        fontSize: "10px",
                        fontWeight: 600,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {userInitials(user)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {userLabel(user)}
                      </div>
                      <div
                        style={{
                          fontSize: "11px",
                          color: "var(--gray-10)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        @{user.username}
                      </div>
                    </div>
                  </div>
                  {active && (
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        backgroundColor: "var(--jade-a4)",
                        color: "var(--jade-11)",
                        padding: "2px 6px",
                        borderRadius: "4px",
                        flexShrink: 0,
                      }}
                    >
                      Tab ↵
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quoted Reply Banner */}
      {replyingTo && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 10px",
            backgroundColor: "var(--gray-a3)",
            border: "1px solid var(--gray-a4)",
            borderRadius: "10px",
            fontSize: "12px",
            color: "var(--gray-11)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              minWidth: 0,
              paddingRight: "8px",
            }}
          >
            <CornerDownRight
              size={14}
              style={{ color: "var(--jade-11)", flexShrink: 0 }}
            />
            <span style={{ whiteSpace: "nowrap" }}>
              Replying to{" "}
              <strong style={{ color: "var(--gray-12)", fontWeight: 600 }}>
                {replyingTo.authorName}
              </strong>
              :
            </span>
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontStyle: "italic",
                color: "var(--gray-10)",
              }}
            >
              &ldquo;{replyingTo.snippet}&rdquo;
            </span>
          </div>
          {onCancelReply && (
            <button
              type="button"
              onClick={onCancelReply}
              title="Cancel reply"
              aria-label="Cancel reply"
              style={{
                border: "none",
                background: "transparent",
                color: "var(--gray-10)",
                cursor: "pointer",
                padding: "2px",
                display: "inline-flex",
                borderRadius: "9999px",
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div style={{ fontSize: "11px", color: "var(--red-11)", paddingLeft: "4px" }}>
          {errorMsg}
        </div>
      )}

      {/* Single-Row WhatsApp-Style Composer Pill */}
      <div
        className="chat-composer-card"
        style={{
          position: "relative",
          backgroundColor: "var(--color-surface)",
          borderRadius: "24px",
          border: "1px solid var(--gray-a5)",
          boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
          padding: "6px 6px 6px 8px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* TipTap Floating Bubble Menu on text selection */}
        {editor && (
          <BubbleMenu
            editor={editor}
            className="chat-bubble-menu"
          >
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleBold().run()}
              className={editor.isActive("bold") ? "is-active" : ""}
              title="Bold"
            >
              <Bold size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleItalic().run()}
              className={editor.isActive("italic") ? "is-active" : ""}
              title="Italic"
            >
              <Italic size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              className={editor.isActive("underline") ? "is-active" : ""}
              title="Underline"
            >
              <UnderlineIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleStrike().run()}
              className={editor.isActive("strike") ? "is-active" : ""}
              title="Strikethrough"
            >
              <Strikethrough size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().toggleCode().run()}
              className={editor.isActive("code") ? "is-active" : ""}
              title="Inline Code"
            >
              <Code size={14} />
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
              className={editor.isActive("link") ? "is-active" : ""}
              title="Link"
            >
              <Link2 size={14} />
            </button>
          </BubbleMenu>
        )}

        {/* Draft Attachments Preview Chips */}
        {attachments.length > 0 && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "8px",
              paddingBottom: "8px",
              borderBottom: "1px solid var(--gray-a2)",
            }}
          >
            {attachments.map((att) => (
              <div
                key={att.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "5px 8px",
                  backgroundColor: "var(--gray-a2)",
                  border: "1px solid var(--gray-a4)",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "var(--gray-12)",
                }}
              >
                {att.isImage && att.previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={att.previewUrl}
                    alt={att.file.name}
                    style={{
                      width: "22px",
                      height: "22px",
                      borderRadius: "4px",
                      objectFit: "cover",
                    }}
                  />
                ) : (
                  <FileText size={14} style={{ color: "var(--jade-11)" }} />
                )}
                <span
                  style={{
                    maxWidth: "120px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontWeight: 500,
                  }}
                >
                  {att.file.name}
                </span>
                <span style={{ fontSize: "10px", color: "var(--gray-10)" }}>
                  {formatChatFileSize(att.file.size)}
                </span>
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  title="Remove attachment"
                  aria-label={`Remove ${att.file.name}`}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "var(--gray-10)",
                    cursor: "pointer",
                    display: "inline-flex",
                    padding: "2px",
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Single Row: Attach Menu + TipTap Input + Send */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: "6px",
          }}
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) addFiles(files);
              e.target.value = "";
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.zip"
            style={{ display: "none" }}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) addFiles(files);
              e.target.value = "";
            }}
          />

          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <button
                type="button"
                disabled={disabled || isSubmitting}
                title="Attach photo or file"
                aria-label="Attach photo or file"
                className="chat-toolbar-btn"
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "9999px",
                  flexShrink: 0,
                }}
              >
                <Paperclip size={17} />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content side="top" align="start" variant="soft">
              <DropdownMenu.Item
                onSelect={() => imageInputRef.current?.click()}
                style={{ cursor: "pointer" }}
              >
                <ImageIcon size={15} />
                <span>Photo / Image</span>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => fileInputRef.current?.click()}
                style={{ cursor: "pointer" }}
              >
                <FileText size={15} />
                <span>Document / File</span>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>

          <div className="chat-tiptap-wrap">
            <EditorContent editor={editor} />
          </div>

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!canSubmit}
            title="Send message (Enter)"
            aria-label="Send message"
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "9999px",
              border: "none",
              backgroundColor: "#15803d",
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: canSubmit ? "pointer" : "not-allowed",
              opacity: canSubmit ? 1 : 0.35,
              flexShrink: 0,
              transition: "transform 0.12s ease, opacity 0.12s ease",
            }}
          >
            {isSubmitting ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <SendHorizontal size={14} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
