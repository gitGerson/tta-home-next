"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Code,
  Link2,
  Unlink,
  Check,
  X,
} from "lucide-react";
import { isHtmlContent, plainTextToHtml } from "../../utils/rich-text";

export interface MessageCopyEditorHandle {
  insertVariable: (variableName: string) => void;
}

interface MessageCopyEditorProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

function normalizeLinkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export const MessageCopyEditor = forwardRef<MessageCopyEditorHandle, MessageCopyEditorProps>(
  function MessageCopyEditor(
    {
      value,
      onChange,
      disabled = false,
      placeholder = "Ketik template balasan pesan untuk pelanggan...",
    },
    ref
  ) {
    const isSyncingExternalRef = useRef(false);
    const lastEmittedHtmlRef = useRef<string>(value || "");
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    const [isLinkInputOpen, setIsLinkInputOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState("");

    const editor = useEditor({
      immediatelyRender: false,
      editable: !disabled,
      content: plainTextToHtml(value),
      extensions: [
        StarterKit.configure({
          heading: false,
          codeBlock: false,
          blockquote: false,
        }),
        Placeholder.configure({
          placeholder,
        }),
        Underline,
        Link.configure({
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          HTMLAttributes: {
            target: "_blank",
            rel: "noopener noreferrer",
          },
        }),
      ],
      editorProps: {
        attributes: {
          class:
            "tiptap tiptap-content max-w-none focus:outline-none min-h-[82px] max-h-[200px] overflow-y-auto px-2.5 py-2 text-xs font-sans leading-relaxed [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_a]:text-[#15803d] [&_a]:underline [&_code]:bg-neutral-100 [&_code]:text-emerald-700 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded-sm",
        },
      },
      onUpdate: ({ editor: instance }) => {
        if (isSyncingExternalRef.current) return;
        const html = instance.isEmpty ? "" : instance.getHTML();
        lastEmittedHtmlRef.current = html;
        onChangeRef.current(html);
      },
      onSelectionUpdate: () => {
        setIsLinkInputOpen(false);
      },
    });

    // Keep editable state synced with Edit/View Mode
    useEffect(() => {
      if (!editor) return;
      editor.setEditable(!disabled);
      if (disabled) {
        setIsLinkInputOpen(false);
      }
    }, [editor, disabled]);

    // Sync external value changes (switching nodes, rollback, remote collaboration)
    useEffect(() => {
      if (!editor) return;
      const incoming = value || "";
      if (incoming === lastEmittedHtmlRef.current) return;

      const normalizedIncoming = isHtmlContent(incoming)
        ? incoming
        : plainTextToHtml(incoming);
      const currentHtml = editor.isEmpty ? "" : editor.getHTML();

      if (normalizedIncoming !== currentHtml) {
        isSyncingExternalRef.current = true;
        editor.commands.setContent(normalizedIncoming, { emitUpdate: false });
        lastEmittedHtmlRef.current = incoming;
        isSyncingExternalRef.current = false;
      }
    }, [editor, value]);

    useImperativeHandle(
      ref,
      () => ({
        insertVariable(variableName: string) {
          if (!editor || disabled) return;
          const token = `{{${variableName}}}`;
          editor.chain().focus().insertContent(token).run();
        },
      }),
      [editor, disabled]
    );

    const handleOpenLinkInput = () => {
      if (!editor) return;
      const existingHref = (editor.getAttributes("link").href as string | undefined) || "";
      setLinkUrl(existingHref || "https://");
      setIsLinkInputOpen(true);
    };

    const handleApplyLink = () => {
      if (!editor) return;
      const normalized = normalizeLinkUrl(linkUrl);
      if (!normalized) {
        editor.chain().focus().extendMarkRange("link").unsetLink().run();
      } else {
        editor
          .chain()
          .focus()
          .extendMarkRange("link")
          .setLink({ href: normalized })
          .run();
      }
      setIsLinkInputOpen(false);
    };

    const handleRemoveLink = () => {
      if (!editor) return;
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setIsLinkInputOpen(false);
    };

    return (
      <div
        className={`relative w-full rounded-lg border text-xs transition-colors select-text ${
          disabled
            ? "bg-neutral-50 border-neutral-200/90 text-neutral-500 cursor-not-allowed opacity-85"
            : "bg-white border-neutral-300/90 text-neutral-900 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20"
        }`}
      >
        {editor && !disabled && (
          <BubbleMenu
            editor={editor}
            options={{ placement: "top", offset: 6 }}
            shouldShow={({ editor: instance, from, to }) =>
              instance.isEditable && from !== to
            }
            className="flex flex-col gap-1 bg-white/95 text-neutral-800 backdrop-blur-md rounded-xl p-1 shadow-xl border border-neutral-200/90 text-xs z-50"
          >
            {!isLinkInputOpen ? (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleBold().run()}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("bold")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title="Bold"
                  aria-label="Bold"
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleItalic().run()}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("italic")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title="Italic"
                  aria-label="Italic"
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleUnderline().run()}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("underline")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title="Underline"
                  aria-label="Underline"
                >
                  <UnderlineIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleStrike().run()}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("strike")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title="Strikethrough"
                  aria-label="Strikethrough"
                >
                  <Strikethrough className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().toggleCode().run()}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("code")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title="Inline Code"
                  aria-label="Inline Code"
                >
                  <Code className="w-3.5 h-3.5" />
                </button>

                <div className="w-px h-4 bg-neutral-200 mx-0.5" />

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleOpenLinkInput}
                  className={`p-1.5 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer ${
                    editor.isActive("link")
                      ? "bg-emerald-50 text-emerald-700 font-bold"
                      : "text-neutral-600"
                  }`}
                  title={editor.isActive("link") ? "Edit Link" : "Insert Link"}
                  aria-label={editor.isActive("link") ? "Edit Link" : "Insert Link"}
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>

                {editor.isActive("link") && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleRemoveLink}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 transition-colors cursor-pointer"
                    title="Remove Link"
                    aria-label="Remove Link"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1 px-1 py-0.5">
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyLink();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setIsLinkInputOpen(false);
                    }
                  }}
                  placeholder="https://tongtji.com"
                  autoFocus
                  className="w-44 h-6 px-2 text-[11px] rounded-md border border-neutral-200 focus:outline-none focus:border-emerald-500 text-neutral-800 bg-white"
                />
                <button
                  type="button"
                  onClick={handleApplyLink}
                  className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer transition-colors"
                  title="Apply Link"
                  aria-label="Apply Link"
                >
                  <Check className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsLinkInputOpen(false)}
                  className="p-1 rounded-md hover:bg-neutral-100 text-neutral-500 cursor-pointer transition-colors"
                  title="Cancel"
                  aria-label="Cancel"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </BubbleMenu>
        )}

        <EditorContent editor={editor} />
      </div>
    );
  }
);
