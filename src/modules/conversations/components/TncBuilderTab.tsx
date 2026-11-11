"use client";

import { useState, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Box,
  Flex,
  Card,
  Heading,
  Text,
  Button,
  Switch,
  Badge,
  TextField,
  Callout,
} from "@radix-ui/themes";
import {
  ScrollText,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Minus,
  Link as LinkIcon,
  Undo2,
  Redo2,
  RotateCcw,
  Save,
  Smartphone,
  Eye,
  Code2,
  ShieldCheck,
  Bot,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { getTncConfigAction, updateTncConfigAction } from "../actions";
import {
  DEFAULT_TNC_CONFIG,
  htmlToMarkdown,
  markdownToHtml,
} from "../services/tnc.service";
import { CustomerTncModal } from "./CustomerTncModal";
import type { TncConfigDTO } from "../types";

export function TncBuilderTab() {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Draft form state
  const [isActive, setIsActive] = useState(DEFAULT_TNC_CONFIG.isActive);
  const [title, setTitle] = useState(DEFAULT_TNC_CONFIG.title);
  const [subtitle, setSubtitle] = useState(DEFAULT_TNC_CONFIG.subtitle);
  const [contentHtml, setContentHtml] = useState(DEFAULT_TNC_CONFIG.contentHtml);
  const [markdownSource, setMarkdownSource] = useState(() =>
    htmlToMarkdown(DEFAULT_TNC_CONFIG.contentHtml)
  );
  const [consentNoticeText, setConsentNoticeText] = useState(
    DEFAULT_TNC_CONFIG.consentNoticeText
  );
  const [version, setVersion] = useState(DEFAULT_TNC_CONFIG.version);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  // Editor mode ("visual" | "markdown")
  const [editorMode, setEditorMode] = useState<"visual" | "markdown">("visual");

  // Preview simulation: consent still pending vs. given for this session
  const [previewState, setPreviewState] = useState<"pending" | "accepted">("pending");
  const [showDocPreview, setShowDocPreview] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [2, 3],
        },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
        },
      }),
      Placeholder.configure({
        placeholder:
          "Tulis isi Syarat & Kebijakan Privasi di sini... (Mendukung shortcut Markdown seperti ## Judul, **tebal**, - list, > kutipan)",
      }),
    ],
    content: DEFAULT_TNC_CONFIG.contentHtml,
    editorProps: {
      attributes: {
        class:
          "tnc-customer-prose min-h-[290px] max-h-[440px] overflow-y-auto p-3.5 focus:outline-none",
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      setContentHtml(html);
    },
  });

  useEffect(() => {
    let mounted = true;
    async function load() {
      setIsLoading(true);
      try {
        const res = await getTncConfigAction();
        if (mounted && res.success && res.data) {
          const cfg = res.data;
          setIsActive(cfg.isActive);
          setTitle(cfg.title);
          setSubtitle(cfg.subtitle);
          setContentHtml(cfg.contentHtml);
          setMarkdownSource(htmlToMarkdown(cfg.contentHtml));
          setConsentNoticeText(cfg.consentNoticeText);
          setVersion(cfg.version);
          setUpdatedAt(cfg.updatedAt);
          if (editor) {
            editor.commands.setContent(cfg.contentHtml);
          }
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, [editor]);

  const handleSwitchEditorMode = (nextMode: "visual" | "markdown") => {
    if (nextMode === editorMode) return;
    if (nextMode === "markdown") {
      setMarkdownSource(htmlToMarkdown(contentHtml));
      setEditorMode("markdown");
    } else {
      const convertedHtml = markdownToHtml(markdownSource);
      setContentHtml(convertedHtml);
      editor?.commands.setContent(convertedHtml);
      setEditorMode("visual");
    }
  };

  const handleMarkdownChange = (val: string) => {
    setMarkdownSource(val);
    const converted = markdownToHtml(val);
    setContentHtml(converted);
  };

  const handleAddLink = () => {
    if (!editor) return;
    const prevUrl = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Masukkan URL tautan (https://...):", prevUrl || "https://");
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: url.trim() })
      .run();
  };

  const handleResetDefault = () => {
    setIsActive(DEFAULT_TNC_CONFIG.isActive);
    setTitle(DEFAULT_TNC_CONFIG.title);
    setSubtitle(DEFAULT_TNC_CONFIG.subtitle);
    setContentHtml(DEFAULT_TNC_CONFIG.contentHtml);
    setMarkdownSource(htmlToMarkdown(DEFAULT_TNC_CONFIG.contentHtml));
    setConsentNoticeText(DEFAULT_TNC_CONFIG.consentNoticeText);
    editor?.commands.setContent(DEFAULT_TNC_CONFIG.contentHtml);
    setPreviewState("pending");
    setFeedback({
      type: "success",
      message: "Draft dikembalikan ke template standar Tong Tji. Klik Simpan untuk menerapkan.",
    });
  };

  const handleSave = async () => {
    setFeedback(null);
    setIsSaving(true);
    try {
      const res = await updateTncConfigAction({
        isActive,
        title,
        subtitle,
        contentHtml,
        consentNoticeText,
      });

      if (res.success && res.data) {
        setVersion(res.data.version);
        setUpdatedAt(res.data.updatedAt);
        setFeedback({
          type: "success",
          message: `Konfigurasi T&C (v${res.data.version}) berhasil disimpan dan langsung aktif untuk setiap sesi baru Live Chat.`,
        });
      } else {
        setFeedback({
          type: "error",
          message: res.message || "Gagal menyimpan konfigurasi T&C.",
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const livePreviewConfig: TncConfigDTO = {
    isActive,
    title,
    subtitle,
    contentHtml,
    consentNoticeText,
    version,
    updatedAt,
  };

  return (
    <Flex direction="column" gap="4">
      {/* Top Info Banner */}
      <Card size="2">
        <Flex
          direction={{ initial: "column", sm: "row" }}
          align={{ initial: "start", sm: "center" }}
          justify="between"
          gap="3"
        >
          <Flex align="center" gap="3">
            <Box
              p="2"
              style={{
                backgroundColor: "var(--jade-a3)",
                color: "var(--jade-11)",
                borderRadius: "var(--radius-3)",
              }}
            >
              <ScrollText size={20} />
            </Box>
            <Box>
              <Flex align="center" gap="2" wrap="wrap">
                <Heading size="3" weight="medium">
                  Terms &amp; Conditions (T&amp;C) Builder
                </Heading>
                <Badge color={isActive ? "jade" : "gray"} variant="soft">
                  {isActive ? "Aktif di Setiap Sesi Baru" : "Nonaktif"}
                </Badge>
                <Badge color="blue" variant="outline">
                  Versi v{version}
                </Badge>
              </Flex>
              <Text size="2" color="gray">
                Susun Syarat &amp; Kebijakan Privasi menggunakan Rich Editor atau Markdown. T&amp;C akan ditampilkan kepada pelanggan setiap kali sesi Live Chat baru dimulai.
              </Text>
            </Box>
          </Flex>

          {updatedAt && (
            <Text size="1" color="gray" style={{ whiteSpace: "nowrap" }}>
              Diperbarui:{" "}
              {new Date(updatedAt).toLocaleString("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </Text>
          )}
        </Flex>
      </Card>

      {feedback && (
        <Callout.Root
          color={feedback.type === "success" ? "jade" : "red"}
          size="1"
        >
          <Callout.Icon>
            {feedback.type === "success" ? (
              <CheckCircle2 size={15} />
            ) : (
              <AlertCircle size={15} />
            )}
          </Callout.Icon>
          <Callout.Text>{feedback.message}</Callout.Text>
        </Callout.Root>
      )}

      {/* Main Split Workspace: Editor (Left) + Live Customer Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: T&C Rich / Markdown Builder */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <Card size="3">
            <Flex direction="column" gap="4">
              {/* Toggle Active */}
              <Flex
                align="center"
                justify="between"
                p="3"
                style={{
                  backgroundColor: "var(--gray-a2)",
                  borderRadius: "var(--radius-3)",
                  border: "1px solid var(--gray-a4)",
                }}
              >
                <Box>
                  <Text as="div" size="2" weight="medium">
                    Wajibkan Persetujuan T&amp;C Setiap Sesi Baru Dimulai
                  </Text>
                  <Text as="div" size="1" color="gray">
                    Pelanggan menyetujui S&amp;K saat memilih opsi pertama atau mengirim pesan pertama di setiap sesi baru.
                  </Text>
                </Box>
                <Switch
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  color="jade"
                />
              </Flex>

              {/* Title & Consent Sentence */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Box>
                  <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
                    Judul Modal S&amp;K
                  </Text>
                  <TextField.Root
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Syarat & Ketentuan"
                  />
                </Box>

                <Box>
                  <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
                    Kalimat Persetujuan di Chat
                  </Text>
                  <TextField.Root
                    value={consentNoticeText}
                    onChange={(e) => setConsentNoticeText(e.target.value)}
                    placeholder="Dengan memilih opsi atau mengirim pesan, Anda menyetujui"
                  />
                  <Text as="div" size="1" color="gray" mt="1">
                    Diikuti tautan judul S&amp;K di bawah tombol pilihan pertama.
                  </Text>
                </Box>
              </div>

              {/* Rich Editor / Markdown Container */}
              <Box>
                <Flex align="center" justify="between" mb="2" wrap="wrap" gap="2">
                  <Box>
                    <Text as="div" size="2" weight="medium">
                      Isi Dokumen S&amp;K
                    </Text>
                    <Text as="div" size="1" color="gray">
                      Gunakan toolbar visual atau ketik sintaks Markdown (`##`, `**tebal**`, `- list`, `&gt; highlight`).
                    </Text>
                  </Box>

                  {/* Mode Switcher */}
                  <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-100/80 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSwitchEditorMode("visual")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                        editorMode === "visual"
                          ? "bg-white text-emerald-800 shadow-2xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Rich Editor</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchEditorMode("markdown")}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                        editorMode === "markdown"
                          ? "bg-white text-emerald-800 shadow-2xs"
                          : "text-gray-600 hover:text-gray-900"
                      }`}
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>Markdown (.md)</span>
                    </button>
                  </div>
                </Flex>

                {editorMode === "visual" ? (
                  <div className="rounded-xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
                    {/* Formatting Toolbar */}
                    <div className="flex items-center flex-wrap gap-1 px-2.5 py-1.5 bg-gray-50 border-b border-gray-200">
                      <ToolbarButton
                        active={editor?.isActive("heading", { level: 2 })}
                        onClick={() =>
                          editor?.chain().focus().toggleHeading({ level: 2 }).run()
                        }
                        title="Heading Bagian (H2)"
                      >
                        <Heading2 className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={editor?.isActive("heading", { level: 3 })}
                        onClick={() =>
                          editor?.chain().focus().toggleHeading({ level: 3 }).run()
                        }
                        title="Sub-Heading (H3)"
                      >
                        <Heading3 className="w-4 h-4" />
                      </ToolbarButton>

                      <div className="w-px h-4 bg-gray-300 mx-1" />

                      <ToolbarButton
                        active={editor?.isActive("bold")}
                        onClick={() => editor?.chain().focus().toggleBold().run()}
                        title="Tebal (Bold)"
                      >
                        <Bold className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={editor?.isActive("italic")}
                        onClick={() => editor?.chain().focus().toggleItalic().run()}
                        title="Miring (Italic)"
                      >
                        <Italic className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={editor?.isActive("underline")}
                        onClick={() => editor?.chain().focus().toggleUnderline().run()}
                        title="Garis Bawah (Underline)"
                      >
                        <UnderlineIcon className="w-4 h-4" />
                      </ToolbarButton>

                      <div className="w-px h-4 bg-gray-300 mx-1" />

                      <ToolbarButton
                        active={editor?.isActive("bulletList")}
                        onClick={() => editor?.chain().focus().toggleBulletList().run()}
                        title="Daftar Poin (Bullet List)"
                      >
                        <List className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={editor?.isActive("orderedList")}
                        onClick={() =>
                          editor?.chain().focus().toggleOrderedList().run()
                        }
                        title="Daftar Nomor (Ordered List)"
                      >
                        <ListOrdered className="w-4 h-4" />
                      </ToolbarButton>

                      <div className="w-px h-4 bg-gray-300 mx-1" />

                      <ToolbarButton
                        active={editor?.isActive("blockquote")}
                        onClick={() => editor?.chain().focus().toggleBlockquote().run()}
                        title="Kotak Sorotan / Kutipan Penting"
                      >
                        <Quote className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={false}
                        onClick={() =>
                          editor?.chain().focus().setHorizontalRule().run()
                        }
                        title="Garis Pemisah (Divider)"
                      >
                        <Minus className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={editor?.isActive("link")}
                        onClick={handleAddLink}
                        title="Sisipkan / Hapus Tautan URL"
                      >
                        <LinkIcon className="w-4 h-4" />
                      </ToolbarButton>

                      <div className="flex-1" />

                      <ToolbarButton
                        active={false}
                        onClick={() => editor?.chain().focus().undo().run()}
                        title="Undo"
                      >
                        <Undo2 className="w-4 h-4" />
                      </ToolbarButton>
                      <ToolbarButton
                        active={false}
                        onClick={() => editor?.chain().focus().redo().run()}
                        title="Redo"
                      >
                        <Redo2 className="w-4 h-4" />
                      </ToolbarButton>
                    </div>

                    {/* Rich Editor Content */}
                    {isLoading ? (
                      <div className="min-h-[290px] flex items-center justify-center text-gray-400 text-xs gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memuat dokumen S&amp;K...</span>
                      </div>
                    ) : (
                      <EditorContent editor={editor} />
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-gray-200 bg-slate-950 text-slate-100 overflow-hidden shadow-2xs">
                    <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span>tnc-policy.md (Markdown Mode)</span>
                      <span>Mendukung: ## Heading, **Bold**, *Italic*, - List, 1. List, &gt; Callout</span>
                    </div>
                    <textarea
                      value={markdownSource}
                      onChange={(e) => handleMarkdownChange(e.target.value)}
                      rows={14}
                      className="w-full p-3.5 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed focus:outline-none resize-y"
                      placeholder="## 1. Ketentuan Umum..."
                    />
                  </div>
                )}
              </Box>

              {/* Footer Actions */}
              <Flex align="center" justify="between" pt="2" wrap="wrap" gap="3">
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  onClick={handleResetDefault}
                  disabled={isSaving}
                >
                  <RotateCcw size={15} />
                  Reset ke Default
                </Button>

                <Button
                  type="button"
                  color="jade"
                  onClick={handleSave}
                  disabled={isSaving || isLoading}
                >
                  {isSaving ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Save size={15} />
                  )}
                  Simpan Perubahan T&amp;C
                </Button>
              </Flex>
            </Flex>
          </Card>
        </div>

        {/* Right Column: Sticky Live Customer View Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 flex flex-col gap-3">
          <Card size="2">
            <Flex direction="column" gap="3">
              <Flex align="center" justify="between" wrap="wrap" gap="2">
                <Flex align="center" gap="2">
                  <Smartphone size={16} style={{ color: "var(--jade-11)" }} />
                  <Text size="2" weight="medium">
                    Live Customer View Preview
                  </Text>
                  <Badge color="jade" variant="soft" size="1">
                    <Sparkles size={11} />
                    Real-Time
                  </Badge>
                </Flex>

                {/* Simulation State Toggle */}
                <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPreviewState("pending")}
                    className={`px-2 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      previewState === "pending"
                        ? "bg-white text-emerald-800 shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Awal Sesi
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewState("accepted")}
                    className={`px-2 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      previewState === "accepted"
                        ? "bg-white text-emerald-800 shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Setelah Disetujui
                  </button>
                </div>
              </Flex>

              {/* Simulated Smartphone Frame */}
              <div className="w-full max-w-[380px] h-[620px] mx-auto rounded-[28px] border-[6px] border-slate-800 bg-[#f8fafc] shadow-xl overflow-hidden flex flex-col relative font-sans">
                {/* Simulated Customer Top Header */}
                <header className="bg-[#15803d] text-white px-3.5 py-2.5 flex items-center justify-between shrink-0 shadow-sm z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-white/15 border border-white/20 flex items-center justify-center font-bold text-xs">
                      TT
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight flex items-center gap-1.5">
                        <span>Tong Tji Customer Care</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                      </div>
                      <p className="text-[10px] text-emerald-100/90">
                        Halo, Pelanggan Tong Tji
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowDocPreview(true)}
                      className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/15 hover:bg-white/25 border border-white/25 px-2 py-0.5 rounded-full text-white transition-colors cursor-pointer"
                      title="Klik untuk simulasi buka S&K dari header"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>S&amp;K</span>
                    </button>
                  </div>
                </header>

                {/* Simulated Chat Stream Wrapper */}
                <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
                  {showDocPreview && (
                    <CustomerTncModal
                      config={livePreviewConfig}
                      accepted={previewState === "accepted"}
                      onClose={() => setShowDocPreview(false)}
                    />
                  )}

                  <div className="flex-1 p-3.5 flex flex-col gap-2.5 overflow-y-auto relative">
                    <div className="flex justify-center my-1">
                      <span className="px-2.5 py-0.5 bg-gray-200/80 rounded-full text-[10px] text-gray-600">
                        Sesi Percakapan Baru Dimulai
                      </span>
                    </div>

                    <div className="flex flex-col items-start max-w-[85%]">
                      <div className="flex items-center gap-1 mb-1 text-[10px] text-gray-400">
                        <div className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-[#15803d] flex items-center justify-center">
                          <Bot className="w-2.5 h-2.5" />
                        </div>
                        <span className="font-semibold text-gray-700">Tong Tji Bot</span>
                        <span>•</span>
                        <span>10.00</span>
                      </div>
                      <div className="p-3 rounded-2xl rounded-tl-xs bg-white border border-gray-200/80 text-xs text-gray-800 shadow-2xs space-y-2">
                        <p>
                          Halo! Selamat datang di Layanan Resmi Customer Care Tong Tji. Silakan pilih kategori layanan yang Anda butuhkan:
                        </p>
                        <div className="flex flex-col gap-1.5 pt-1">
                          <div className="py-1.5 px-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] font-semibold text-emerald-950 flex justify-between">
                            <span>1. Keluhan / Informasi Produk</span>
                            <span>→</span>
                          </div>
                          <div className="py-1.5 px-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-[11px] font-semibold text-emerald-950 flex justify-between">
                            <span>2. Layanan Outlet Kuliner (Tea House)</span>
                            <span>→</span>
                          </div>
                        </div>
                        {previewState === "pending" && isActive && (
                          <p className="pt-1 text-[10px] leading-snug text-gray-500">
                            {consentNoticeText.trim() || DEFAULT_TNC_CONFIG.consentNoticeText}{" "}
                            <button
                              type="button"
                              onClick={() => setShowDocPreview(true)}
                              className="font-semibold text-[#15803d] underline cursor-pointer"
                            >
                              {title.trim() || DEFAULT_TNC_CONFIG.title}
                            </button>
                            .
                          </p>
                        )}
                      </div>
                    </div>

                    {previewState === "accepted" && (
                      <div className="mt-auto p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-[11px] text-emerald-800">
                        <p className="font-medium">
                          ✓ Pelanggan telah menyetujui T&amp;C untuk sesi ini.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Simulated Bottom Composer */}
                <div className="px-3 py-2.5 bg-white border-t border-gray-200 flex items-center gap-2 shrink-0">
                  <div className="flex-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] text-gray-400">
                    Ketik pesan Anda di sini...
                  </div>
                  <div className="w-8 h-8 rounded-xl bg-[#15803d] opacity-50 text-white flex items-center justify-center text-xs">
                    →
                  </div>
                </div>
              </div>
            </Flex>
          </Card>
        </div>
      </div>
    </Flex>
  );
}

function ToolbarButton({
  active,
  onClick,
  title,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
        active
          ? "bg-emerald-100 text-emerald-900 font-semibold"
          : "text-gray-600 hover:bg-gray-200/70 hover:text-gray-900"
      }`}
    >
      {children}
    </button>
  );
}

