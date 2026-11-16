"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import { realtimeClient } from "@/realtime/client";
import {
  sendCustomerMessageAction,
  startNewCustomerSessionAction,
  loadOlderCustomerSessionAction,
} from "../actions";
import type {
  MessageDTO,
  CustomerIdentityDTO,
  ConversationSessionDTO,
  TncConfigDTO,
} from "../types";
import { CustomerTncModal } from "./CustomerTncModal";
import { DEFAULT_TNC_CONFIG } from "../services/tnc.service";
import { TurnstileWidget } from "@/modules/captcha/components/TurnstileWidget";
import { getTurnstileConfigAction } from "@/modules/captcha/actions";
import { getMaskedMediaUrl } from "../utils/media";
import { sanitizeHtml } from "@/lib/sanitize";
import { isSameDay, formatDateDivider } from "../utils/format";
import {
  SendHorizontal,
  Bot,
  User,
  ShieldCheck,
  Loader2,
  X,
  Paperclip,
  FileText,
  Download,
  ExternalLink,
  CheckCircle2,
  RotateCcw,
  Eye,
  History,
} from "lucide-react";
import { CustomerFormFillModal } from "@/modules/forms/components/CustomerFormFillModal";

interface AttachmentItem {
  url: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  isImage?: boolean;
}

interface CustomerChatViewProps {
  token: string;
  initialData: {
    room: {
      id: string;
      sessionToken: string;
    };
    customer: CustomerIdentityDTO;
    session: ConversationSessionDTO | null;
    messages: MessageDTO[];
    hasOlderSessions?: boolean;
    tncConfig?: TncConfigDTO;
  };
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes === 0) return "";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

const INTERNAL_MEDIA_PATTERN = /conversations(?:\/|%2F)(?:files|images)(?:\/|%2F)/i;

/**
 * Private uploads are served through the authorized preview route; the customer
 * proves access with the room token. External (e.g. chatbot CDN) URLs pass through.
 */
function withCustomerAccess(item: AttachmentItem, token: string): AttachmentItem {
  if (!item.url || !INTERNAL_MEDIA_PATTERN.test(item.url)) return item;
  return {
    ...item,
    url: getMaskedMediaUrl({ url: item.url, customerToken: token }),
  };
}

function getAttachments(message: MessageDTO, token: string): AttachmentItem[] {
  return getRawAttachments(message).map((item) => withCustomerAccess(item, token));
}

function getRawAttachments(message: MessageDTO): AttachmentItem[] {
  // If metadata has attachments array
  if (
    message.metadata &&
    Array.isArray((message.metadata as Record<string, unknown>).attachments)
  ) {
    return (message.metadata as Record<string, unknown>).attachments as AttachmentItem[];
  }

  // Fallback if message has mediaUrl
  if (message.mediaUrl) {
    const url = message.mediaUrl;
    const isImg =
      /\.(jpeg|jpg|png|gif|webp|svg|bmp|avif)(\?.*)?$/i.test(url) ||
      url.startsWith("data:image/") ||
      url.startsWith("/api/chatbot/media");
    let fileName = "";
    try {
      const pathname = new URL(url).pathname;
      const raw = pathname.split("/").pop() || "Lampiran";
      fileName = decodeURIComponent(raw).replace(/^\d+_[a-f0-9-]+_/i, "");
    } catch {
      fileName = decodeURIComponent(url.split("/").pop()?.split("?")[0] || "Lampiran");
    }
    return [
      {
        url,
        fileName: fileName || (isImg ? "Foto" : "Dokumen"),
        isImage: isImg,
      },
    ];
  }

  return [];
}

export function CustomerChatView({ token, initialData }: CustomerChatViewProps) {
  const [customer, setCustomer] = useState(initialData.customer);
  const [messages, setMessages] = useState<MessageDTO[]>(initialData.messages);
  const [sessionId, setSessionId] = useState<string | undefined>(initialData.session?.id);
  const [hasOlderSessions, setHasOlderSessions] = useState(
    Boolean(initialData.hasOlderSessions)
  );
  const [oldestLoadedSessionId, setOldestLoadedSessionId] = useState<string | null>(
    initialData.session?.id ?? null
  );
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [isAtTop, setIsAtTop] = useState(false);
  const tncActive = initialData.tncConfig?.isActive !== false;
  const [hasConsented, setHasConsented] = useState(initialData.customer.hasAcceptedConsent);
  const [isSessionEnded, setIsSessionEnded] = useState(
    initialData.session?.status === "RESOLVED" || initialData.session?.status === "CLOSED"
  );
  const [showTncPreview, setShowTncPreview] = useState(false);
  // Turnstile token sent with the consenting tap/send (single-use; key remounts the widget)
  const [turnstileConfig, setTurnstileConfig] = useState<{ enabled: boolean; siteKey: string } | null>(null);
  const turnstileTokenRef = useRef<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{
    url: string;
    fileName: string;
    maskedUrl: string;
  } | null>(null);
  const [activeFormModal, setActiveFormModal] = useState<{
    templateId: string;
    mode: "fill" | "view";
    ticketId?: string;
    messageId?: string;
  } | null>(null);
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [submittedFormMap, setSubmittedFormMap] = useState<Record<string, string>>({});

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!previewImage && !previewPdf) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewImage(null);
        setPreviewPdf(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewImage, previewPdf]);

  const scrollToBottom = useCallback((smooth = true) => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTo({
        top: chatContainerRef.current.scrollHeight,
        behavior: smooth ? "smooth" : "auto",
      });
    } else {
      messagesEndRef.current?.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
        block: "end",
      });
    }
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [scrollToBottom]);

  const updateTopState = useCallback(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    setIsAtTop(el.scrollTop <= 16);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(updateTopState);
    return () => cancelAnimationFrame(id);
  }, [messages.length, hasOlderSessions, updateTopState]);

  const handleLoadOlderSession = useCallback(async () => {
    if (isLoadingOlder || !hasOlderSessions || !oldestLoadedSessionId) return;
    setIsLoadingOlder(true);
    const el = chatContainerRef.current;
    const prevScrollHeight = el?.scrollHeight ?? 0;
    const prevScrollTop = el?.scrollTop ?? 0;

    try {
      const res = await loadOlderCustomerSessionAction(token, oldestLoadedSessionId);
      if (res.success && res.data) {
        const { sessionId: loadedSessionId, messages: olderMsgs, hasMore } = res.data;
        setHasOlderSessions(hasMore);
        if (loadedSessionId) {
          setOldestLoadedSessionId(loadedSessionId);
        }
        if (olderMsgs.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const uniqueOlder = olderMsgs.filter((m) => !existingIds.has(m.id));
            return uniqueOlder.length > 0 ? [...uniqueOlder, ...prev] : prev;
          });
          requestAnimationFrame(() => {
            if (chatContainerRef.current) {
              const newScrollHeight = chatContainerRef.current.scrollHeight;
              chatContainerRef.current.scrollTop =
                prevScrollTop + (newScrollHeight - prevScrollHeight);
            }
          });
        }
      }
    } catch (err) {
      console.error("Failed to load older session:", err);
    } finally {
      setIsLoadingOlder(false);
    }
  }, [isLoadingOlder, hasOlderSessions, oldestLoadedSessionId, token]);

  // Real-time synchronization on session scope
  useEffect(() => {
    if (!sessionId) return;

    // Subscribes with customer opaque room token for authorized websocket access
    const unsubscribe = realtimeClient.subscribe<MessageDTO>(
      `session:${sessionId}`,
      (event) => {
        if (event.type === "conversation.message.created" && event.payload) {
          const newMsg = event.payload;
          if (
            newMsg.senderType === "SYSTEM" &&
            /resolved|diselesaikan/i.test(newMsg.content)
          ) {
            setIsSessionEnded(true);
          }
          setMessages((prev) => {
            const existingIndex = prev.findIndex(
              (m) =>
                m.id === newMsg.id ||
                (newMsg.tempId && (m.tempId === newMsg.tempId || m.id === newMsg.tempId))
            );
            if (existingIndex !== -1) {
              const copy = [...prev];
              copy[existingIndex] = { ...newMsg, pending: false };
              return copy;
            }

            // Fallback for pending message with matching content and sender
            const pendingIndex = prev.findIndex(
              (m) =>
                m.pending &&
                m.senderType === newMsg.senderType &&
                m.content === newMsg.content
            );
            if (pendingIndex !== -1) {
              const copy = [...prev];
              copy[pendingIndex] = { ...newMsg, pending: false };
              return copy;
            }

            return [...prev, newMsg];
          });
          setTimeout(() => scrollToBottom(true), 40);
        }
      },
      token
    );

    return () => {
      unsubscribe();
    };
  }, [sessionId, token, scrollToBottom]);

  // Consent is pending until the first tap/send of the session (shown next to the T&C notice)
  const consentPending = tncActive && !hasConsented && !isSessionEnded;
  const isCaptchaRequired = Boolean(turnstileConfig?.enabled && turnstileConfig.siteKey);

  useEffect(() => {
    if (!consentPending || turnstileConfig) return;
    let ignore = false;
    getTurnstileConfigAction()
      .then((cfg) => {
        if (!ignore) setTurnstileConfig(cfg);
      })
      .catch(() => {
        if (!ignore) setTurnstileConfig({ enabled: false, siteKey: "" });
      });
    return () => {
      ignore = true;
    };
  }, [consentPending, turnstileConfig]);

  const applyStartedSession = useCallback(
    (data?: { sessionId?: string; messages?: MessageDTO[] }) => {
      // A new session always needs fresh consent (when T&C is active)
      setHasConsented(!tncActive);
      setIsSessionEnded(false);
      if (data?.sessionId) {
        setSessionId(data.sessionId);
        setOldestLoadedSessionId((prev) => prev ?? data.sessionId ?? null);
      }
      const newMessages = data?.messages ?? [];
      if (newMessages.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const added = newMessages.filter((m) => !existingIds.has(m.id));
          return added.length > 0 ? [...prev, ...added] : prev;
        });
        setTimeout(() => scrollToBottom(true), 60);
      }
    },
    [tncActive, scrollToBottom]
  );

  // First visit (no session yet): open one in the browser after load, so link
  // previews / crawlers that fetch the page never create sessions.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (initialData.session || autoStartedRef.current) return;
    autoStartedRef.current = true;
    startNewCustomerSessionAction(token)
      .then((res) => {
        if (res.success) applyStartedSession(res.data);
      })
      .catch((err) => console.error("Failed to start session:", err));
  }, [initialData.session, token, applyStartedSession]);

  const handleStartNewSession = async () => {
    setIsStartingSession(true);
    try {
      const res = await startNewCustomerSessionAction(token);
      if (res.success) applyStartedSession(res.data);
    } catch (err) {
      console.error("Failed to start new session:", err);
    } finally {
      setIsStartingSession(false);
    }
  };

  const renderConsentNotice = (className = "") => (
    <p className={`text-[11px] leading-snug text-gray-500 ${className}`}>
      {initialData.tncConfig?.consentNoticeText?.trim() || DEFAULT_TNC_CONFIG.consentNoticeText}{" "}
      <button
        type="button"
        onClick={() => setShowTncPreview(true)}
        className="font-semibold text-[#15803d] underline underline-offset-2 cursor-pointer"
      >
        {initialData.tncConfig?.title?.trim() || DEFAULT_TNC_CONFIG.title}
      </button>
      .
    </p>
  );

  // Show the notice in the composer only when no option prompt is waiting for a tap
  const hasOpenOptionPrompt = messages.some((m, i) => {
    const meta = m.metadata as Record<string, unknown> | null;
    if (!meta?.buttons && !meta?.listItems) return false;
    return !messages
      .slice(i + 1)
      .some((after) => after.senderType === "CUSTOMER" || after.senderType === "BOT");
  });

  // Menus of the current session stay re-selectable until an agent replies;
  // picking an earlier option rewinds the flow to that branch (server-enforced).
  const agentHasReplied = messages.some(
    (m) => m.sessionId === sessionId && m.senderType === "AGENT"
  );
  const canChangeChoice = !isSessionEnded && !agentHasReplied;

  const renderMenuOptions = (msg: MessageDTO, idx: number, kind: "buttons" | "listItems") => {
    const meta = msg.metadata as Record<string, unknown>;
    const options = meta[kind] as Array<{ id: string; label: string }>;
    const nodeId = String(meta.nodeId || "");
    const after = messages.slice(idx + 1);
    const isAnsweredPrompt = after.some(
      (a) => a.senderType === "CUSTOMER" || a.senderType === "BOT"
    );
    // Latest pick from this menu (customers may re-choose); older messages without
    // choice metadata fall back to the next customer reply.
    const picks = after.filter(
      (a) =>
        a.senderType === "CUSTOMER" &&
        (a.metadata as Record<string, unknown> | null)?.sourceNodeId === nodeId
    );
    const lastPickMeta = picks[picks.length - 1]?.metadata as Record<string, unknown> | undefined;
    const selectedId = lastPickMeta
      ? String(lastPickMeta.handleId || lastPickMeta.selectedButtonId || "")
      : "";
    const fallbackLabel = lastPickMeta
      ? undefined
      : after.find((a) => a.senderType === "CUSTOMER")?.content;
    const isLocked = msg.sessionId !== sessionId || !canChangeChoice;
    const isList = kind === "listItems";

    return (
      <div className="mt-2.5 flex flex-col gap-1.5 w-full">
        {options.map((option, optionIdx) => {
          const selected = selectedId
            ? option.id === selectedId
            : isAnsweredPrompt && fallbackLabel === option.label;
          const number = isList ? (
            <span
              className={`font-semibold font-mono text-[11px] shrink-0 ${
                selected ? "text-purple-700" : isLocked ? "text-gray-400" : "text-purple-700"
              }`}
            >
              {optionIdx + 1}.
            </span>
          ) : null;
          // min-w-0 + wrapping keeps long labels inside the bubble on narrow screens
          const label = (
            <div className="flex items-start gap-2 min-w-0 flex-1 pr-2">
              {number}
              <span className="min-w-0 break-words">{option.label}</span>
            </div>
          );

          if (selected) {
            return (
              <div
                key={option.id}
                className={`w-full py-2 px-3 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-between select-none ${
                  isList
                    ? "bg-purple-50 text-purple-950 border border-purple-300"
                    : "bg-emerald-50 text-emerald-950 border border-emerald-300"
                }`}
              >
                {label}
                <span
                  className={`text-xs font-bold shrink-0 ${isList ? "text-purple-700" : "text-emerald-700"}`}
                >
                  ✓ Terpilih
                </span>
              </div>
            );
          }

          if (isLocked) {
            return (
              <div
                key={option.id}
                className="w-full py-2 px-3 bg-gray-50/80 text-gray-400 border border-gray-200/60 rounded-xl text-xs font-normal shadow-2xs flex items-center justify-between opacity-50 select-none cursor-not-allowed"
              >
                {label}
              </div>
            );
          }

          return (
            <button
              key={option.id}
              type="button"
              disabled={isSending}
              onClick={() =>
                handleSelectOption(option.label, {
                  flowId: String(meta.flowId || ""),
                  sourceNodeId: nodeId,
                  handleId: option.id,
                })
              }
              className={`w-full py-2 px-3 bg-white border rounded-xl text-xs shadow-2xs transition-all cursor-pointer text-left flex items-center justify-between group ${
                isList
                  ? "hover:bg-purple-50 active:bg-purple-100 text-purple-950 border-purple-200/90 hover:border-purple-300 font-medium"
                  : "hover:bg-emerald-50 active:bg-emerald-100 text-emerald-950 border-emerald-200/90 hover:border-emerald-300 font-semibold"
              }`}
            >
              {label}
              <span
                className={`group-hover:translate-x-0.5 transition-transform text-xs font-bold shrink-0 ${
                  isList ? "text-purple-600" : "text-emerald-600"
                }`}
              >
                →
              </span>
            </button>
          );
        })}
        {consentPending && !isAnsweredPrompt && renderConsentNotice("mt-2")}
      </div>
    );
  };

  const waitForTurnstileToken = async (timeoutMs = 10_000): Promise<string | undefined> => {
    const deadline = Date.now() + timeoutMs;
    while (!turnstileTokenRef.current && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return turnstileTokenRef.current ?? undefined;
  };

  const handleSendMessage = async (
    attachment?: AttachmentItem,
    customText?: string,
    customMetadata?: Record<string, unknown>
  ) => {
    const text = (customText !== undefined ? customText : inputText).trim();
    if ((!text && !attachment) || isSending) return;

    const sendingConsent = consentPending;
    setInlineError(null);

    const tempId = `cust_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const metadata = customMetadata || (attachment ? { attachments: [attachment] } : null);

    const optimisticMsg: MessageDTO = {
      id: tempId,
      tempId,
      sessionId: sessionId || "new",
      senderType: "CUSTOMER",
      senderId: customer.id,
      content: text,
      mediaUrl: attachment?.url || null,
      metadata,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: true,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    if (customText === undefined) {
      setInputText("");
    }
    setTimeout(() => scrollToBottom(true), 30);
    setIsSending(true);

    try {
      // Invisible bot check: a quick first tap waits briefly for its token
      let captchaToken: string | undefined;
      if (sendingConsent && isCaptchaRequired) {
        captchaToken = await waitForTurnstileToken();
        if (!captchaToken) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          setInlineError("Verifikasi keamanan belum selesai. Silakan coba lagi.");
          return;
        }
      }

      const res = await sendCustomerMessageAction({
        token,
        content: text,
        mediaUrl: attachment?.url || null,
        metadata,
        tempId,
        acceptConsent: sendingConsent || undefined,
        turnstileToken: captchaToken,
      });

      if (sendingConsent) {
        // Turnstile tokens are single-use: get a fresh one for any retry
        turnstileTokenRef.current = null;
        setTurnstileKey((k) => k + 1);
      }

      if (res.success && res.data) {
        if (sendingConsent) {
          setHasConsented(true);
          setCustomer((prev) => ({ ...prev, hasAcceptedConsent: true }));
        }
        const saved = res.data;
        if (saved.sessionId && saved.sessionId !== sessionId) {
          setSessionId(saved.sessionId);
        }
        setMessages((prev) => {
          const alreadyReplaced = prev.some((m) => m.id === saved.id);
          if (alreadyReplaced) {
            // Keep the already reconciled message and only remove any leftover dummy with id === tempId
            return prev.filter((m) => m.id !== tempId);
          }
          return prev.map((m) =>
            m.id === tempId || (m.tempId && m.tempId === tempId)
              ? { ...saved, pending: false }
              : m
          );
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        if (res.code === "CONSENT_REQUIRED") {
          setHasConsented(false);
          setInlineError(res.message || "Silakan setujui Syarat & Ketentuan terlebih dahulu.");
        } else if (
          res.code === "CAPTCHA_FAILED" ||
          res.code === "CHOICE_LOCKED" ||
          res.code === "CHOICE_INVALID"
        ) {
          setInlineError(res.message || "Verifikasi keamanan gagal. Silakan coba lagi.");
        } else {
          alert(res.message || "Gagal mengirim pesan. Silakan coba lagi.");
        }
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSelectOption = (
    label: string,
    choice: { flowId: string; sourceNodeId: string; handleId: string }
  ) => {
    void handleSendMessage(undefined, label, {
      flowId: choice.flowId,
      sourceNodeId: choice.sourceNodeId,
      handleId: choice.handleId,
      selectedButtonId: choice.handleId,
    });
  };

  const handleFileUpload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran file maksimal adalah 10 MB.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("token", token);

      const res = await fetch("/api/conversations/upload", {
        method: "POST",
        headers: {
          "x-session-token": token,
        },
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal mengunggah file");
      }

      await handleSendMessage({
        url: json.data.url,
        fileName: json.data.fileName,
        fileSize: json.data.fileSize,
        mimeType: json.data.mimeType,
        isImage: json.data.isImage,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload gagal";
      alert(msg);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] max-h-[100dvh] w-full max-w-lg mx-auto bg-[#f8fafc] border-x border-gray-200 shadow-xl overflow-hidden font-sans relative">
      {/* Top Header */}
      <header className="sticky top-0 z-20 bg-[#15803d] text-white px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/15 border border-white/20 flex items-center justify-center font-bold text-sm tracking-wider shadow-inner">
            TT
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight flex items-center gap-1.5">
              Tong Tji Customer Care
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            </h1>
            <p className="text-[11px] text-emerald-100/90 leading-tight">
              {customer.name ? `Halo, ${customer.name}` : "Bantuan Layanan Resmi"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-right">
          <button
            type="button"
            onClick={() => setShowTncPreview(true)}
            className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/12 hover:bg-white/20 border border-white/25 px-2.5 py-1 rounded-full text-emerald-50 transition-colors cursor-pointer"
            title="Baca Syarat & Kebijakan Privasi"
          >
            <ShieldCheck className="w-3 h-3" />
            <span>S&amp;K</span>
          </button>
          <span className="text-[10px] font-medium bg-emerald-800/60 border border-emerald-700/80 px-2 py-0.5 rounded-full text-emerald-100">
            Live Chat
          </span>
        </div>
      </header>

      {/* Main Content Area Wrapper */}
      <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
        {/* Read-only T&C document (header S&K button or the consent notice link) */}
        {showTncPreview && (
          <CustomerTncModal
            config={initialData.tncConfig}
            accepted={tncActive && hasConsented}
            onClose={() => setShowTncPreview(false)}
          />
        )}

        <div
          ref={chatContainerRef}
          onScroll={updateTopState}
          className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 relative overscroll-y-contain [will-change:scroll-position]"
        >
          {hasOlderSessions && (
            <div
              className={`sticky top-0 z-10 flex justify-center pointer-events-none transition-all duration-300 ease-out ${
                isAtTop || isLoadingOlder
                  ? "opacity-100 translate-y-0 scale-100 max-h-12 mb-1"
                  : "opacity-0 -translate-y-3 scale-95 max-h-0 overflow-hidden mb-0"
              }`}
            >
              <button
                type="button"
                onClick={handleLoadOlderSession}
                disabled={isLoadingOlder}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-sm border border-emerald-200 text-[#15803d] text-xs font-medium shadow-sm hover:bg-emerald-50 hover:border-emerald-300 active:scale-95 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoadingOlder ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Memuat sesi sebelumnya...</span>
                  </>
                ) : (
                  <>
                    <History className="w-3.5 h-3.5 animate-pulse" />
                    <span>Muat sesi sebelumnya</span>
                  </>
                )}
              </button>
            </div>
          )}

        {/* Message Stream */}
        {messages.map((msg, idx) => {
          const itemKey = msg.id || msg.tempId || `msg_${idx}`;
          const prevMsg = idx > 0 ? messages[idx - 1] : null;

          const msgDate = new Date(msg.createdAt);
          const prevDate = prevMsg ? new Date(prevMsg.createdAt) : null;
          const isNewDay = !prevDate || !isSameDay(msgDate, prevDate);

          const isDifferentSession =
            Boolean(prevMsg && msg.sessionId && prevMsg.sessionId && prevMsg.sessionId !== msg.sessionId);

          const dateDivider = isNewDay ? (
            <div key={`date_${itemKey}`} className="flex items-center justify-center my-3 select-none w-full">
              <span suppressHydrationWarning className="text-[11px] font-medium text-gray-500 bg-gray-100/95 px-3 py-0.5 rounded-full border border-gray-200/90 shadow-2xs">
                {formatDateDivider(msg.createdAt)}
              </span>
            </div>
          ) : null;

          const sessionDivider = isDifferentSession ? (
            <div key={`session_${itemKey}`} className="flex items-center gap-3 my-2.5 select-none w-full">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-[10px] font-medium text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full border border-gray-200">
                Sesi Percakapan Baru
              </span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>
          ) : null;

          if (msg.senderType === "SYSTEM") {
            return (
              <div key={itemKey} className="flex flex-col gap-2 my-1 w-full">
                {dateDivider}
                {sessionDivider}
                <div className="flex justify-center select-none">
                  <span suppressHydrationWarning className="px-3 py-1 bg-gray-200/80 border border-gray-300/60 rounded-full text-[11px] text-gray-600 font-sans text-center">
                    {msg.content} • {formatMessageTime(msg.createdAt)}
                  </span>
                </div>
              </div>
            );
          }

          const isMe = msg.senderType === "CUSTOMER";
          const isBot = msg.senderType === "BOT";
          const author = isMe ? "Anda" : isBot ? "Tong Tji Bot" : msg.senderName || "Customer Care";
          const isHtml = /<\/?[a-z][\s\S]*>/i.test(msg.content);

          const attachments = getAttachments(msg, token);
          const hasText = Boolean(msg.content && msg.content.trim().length > 0);
          const imageAttachments = attachments.filter((a) => a.isImage);
          const fileAttachments = attachments.filter((a) => !a.isImage);
          const isImageOnly = !hasText && imageAttachments.length > 0 && fileAttachments.length === 0;
          const isFileOnly = !hasText && fileAttachments.length > 0 && imageAttachments.length === 0;

          return (
            <div key={itemKey} className="flex flex-col w-full">
              {dateDivider}
              {sessionDivider}
              <div
                style={{ contentVisibility: "auto", containIntrinsicSize: "auto 60px" }}
                className={`flex flex-col ${isMe ? "items-end" : "items-start"} max-w-[85%] ${
                  isMe ? "self-end" : "self-start"
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-gray-400">
                  {!isMe && (
                    <div className="w-4 h-4 rounded-full bg-emerald-100 text-[#15803d] flex items-center justify-center">
                      {isBot ? <Bot className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                    </div>
                  )}
                  <span className="font-semibold text-gray-700">{author}</span>
                  <span>•</span>
                  <span
                    suppressHydrationWarning
                    className="font-mono text-[10px] cursor-default"
                    title={new Date(msg.createdAt).toLocaleString("id-ID", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  >
                    {formatMessageTime(msg.createdAt)}
                  </span>
                </div>

              {isImageOnly ? (
                /* Image-only message: clean preview without giant colored padding */
                <div className={`flex flex-col gap-1.5 ${msg.pending ? "opacity-75" : ""}`}>
                  {imageAttachments.map((img, i) => (
                    <div
                      key={i}
                      className={`overflow-hidden rounded-2xl shadow-sm ${
                        isMe
                          ? "rounded-tr-xs border border-emerald-600/30 bg-emerald-50/20"
                          : "rounded-tl-xs border border-gray-200 bg-white"
                      }`}
                    >
                      <div className="relative group cursor-pointer">
                        <Image
                          src={img.url}
                          alt={img.fileName || "Foto lampiran"}
                          width={320}
                          height={240}
                          unoptimized
                          onClick={() => setPreviewImage(img.url)}
                          className="max-h-72 h-auto w-auto max-w-[280px] sm:max-w-[320px] rounded-2xl object-cover hover:opacity-95 transition-opacity"
                        />
                        <div suppressHydrationWarning
                          className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono select-none">
                          {formatMessageTime(msg.createdAt)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : isFileOnly ? (
                /* File-only message: subtle outline card without heavy solid background */
                <div
                  className={`flex flex-col gap-1.5 min-w-[240px] sm:min-w-[280px] max-w-[320px] ${
                    msg.pending ? "opacity-75" : ""
                  }`}
                >
                  {fileAttachments.map((file, i) => {
                    const isPdf =
                      /\.pdf(\?.*)?$/i.test(file.url) || file.mimeType?.includes("pdf");
                    const maskedUrl = getMaskedMediaUrl({
                      url: file.url,
                      fileName: file.fileName,
                      customerToken: token,
                    });

                    if (isPdf) {
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            setPreviewPdf({
                              url: file.url,
                              fileName: file.fileName || "Dokumen.pdf",
                              maskedUrl,
                            })
                          }
                          className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-all shadow-2xs group cursor-pointer text-left ${
                            isMe
                              ? "rounded-tr-xs border border-emerald-600/30 bg-white hover:border-emerald-600/60 hover:bg-emerald-50/25"
                              : "rounded-tl-xs border border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/80"
                          }`}
                        >
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-red-50 text-red-600 border border-red-100 group-hover:scale-105 transition-transform">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-xs sm:text-[13px] text-gray-900 truncate">
                              {file.fileName || "Dokumen PDF"}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500 font-mono">
                              <span>
                                {file.fileSize ? formatFileSize(file.fileSize) : "Dokumen PDF"}
                              </span>
                              <span>•</span>
                              <span className="text-emerald-700 font-sans font-medium">
                                Pratinjau
                              </span>
                            </div>
                          </div>
                          <div
                            className="w-8 h-8 rounded-lg bg-gray-50 group-hover:bg-red-50 text-gray-400 group-hover:text-red-600 flex items-center justify-center shrink-0 transition-colors shadow-2xs border border-gray-200/60"
                            title="Lihat Pratinjau Dokumen"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </div>
                        </button>
                      );
                    }

                    return (
                      <a
                        key={i}
                        href={`${maskedUrl}&download=true`}
                        download={file.fileName}
                        className={`w-full flex items-center gap-3 p-3 rounded-2xl transition-all shadow-2xs group cursor-pointer text-left ${
                          isMe
                            ? "rounded-tr-xs border border-emerald-600/30 bg-white hover:border-emerald-600/60 hover:bg-emerald-50/25"
                            : "rounded-tl-xs border border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/80"
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-100 group-hover:scale-105 transition-transform">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-xs sm:text-[13px] text-gray-900 truncate">
                            {file.fileName || "Dokumen"}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500 font-mono">
                            <span>
                              {file.fileSize ? formatFileSize(file.fileSize) : "File Lampiran"}
                            </span>
                            <span>•</span>
                            <span className="text-emerald-700 font-sans font-medium">Unduh</span>
                          </div>
                        </div>
                        <div className="w-8 h-8 rounded-lg bg-gray-50 group-hover:bg-emerald-50 text-gray-400 group-hover:text-emerald-700 flex items-center justify-center shrink-0 transition-colors shadow-2xs border border-gray-200/60">
                          <Download className="w-3.5 h-3.5" />
                        </div>
                      </a>
                    );
                  })}
                </div>
              ) : (
                /* Standard Message Bubble: Text, files, or captioned images */
                <div
                  className={`p-3 max-w-full min-w-0 rounded-2xl overflow-hidden text-xs sm:text-[13px] leading-relaxed break-words shadow-2xs ${
                    isMe
                      ? "bg-[#15803d] text-white rounded-tr-xs"
                      : "bg-white text-gray-800 border border-gray-200/80 rounded-tl-xs"
                  } ${msg.pending ? "opacity-75" : ""}`}
                >
                  {/* Header / Captioned images (flush edge-to-edge at top of bubble) */}
                  {imageAttachments.length > 0 && (
                    <div className="-mx-3 -mt-3 mb-2.5 flex flex-col border-b border-black/5 bg-neutral-50">
                      {imageAttachments.map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPreviewImage(img.url)}
                          className="block cursor-pointer focus:outline-none w-full"
                        >
                          <Image
                            src={img.url}
                            alt={img.fileName || "Foto lampiran"}
                            width={360}
                            height={280}
                            unoptimized
                            className="w-full h-auto max-h-80 object-contain hover:opacity-95 transition-opacity block"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Text content */}
                  {hasText && (
                    <div className={isMe ? "text-white" : ""}>
                      {isHtml ? (
                        <div
                          className={`tiptap-content break-words [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-sm [&_code]:font-mono ${
                            isMe
                              ? "text-white [&_p]:text-white [&_span]:text-white [&_strong]:text-white [&_em]:text-white [&_code]:bg-emerald-800/60 [&_code]:text-emerald-100 [&_a]:text-emerald-100 [&_a]:underline hover:[&_a]:text-white"
                              : "[&_code]:bg-gray-100 [&_code]:text-emerald-700 [&_a]:text-[#15803d] [&_a]:underline [&_a]:font-medium hover:[&_a]:text-emerald-800"
                          }`}
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(msg.content) }}
                        />
                      ) : (
                        <p className={`whitespace-pre-wrap ${isMe ? "text-white" : ""}`}>{msg.content}</p>
                      )}
                    </div>
                  )}

                  {/* Interactive Button Options */}
                  {Boolean((msg.metadata as Record<string, unknown> | null)?.buttons) &&
                    renderMenuOptions(msg, idx, "buttons")}

                  {/* Interactive List Menu Items */}
                  {Boolean((msg.metadata as Record<string, unknown> | null)?.listItems) &&
                    renderMenuOptions(msg, idx, "listItems")}

                  {/* Form Request Intake Card */}
                  {Boolean((msg.metadata as Record<string, unknown> | null)?.formTemplateId) && (() => {
                    const formTemplateIdStr = String((msg.metadata as Record<string, unknown>).formTemplateId);
                    const afterSlice = messages.slice(idx + 1);
                    const nextFormIdx = afterSlice.findIndex(
                      (after) =>
                        after.senderType !== "SYSTEM" &&
                        Boolean((after.metadata as Record<string, unknown> | null)?.formTemplateId)
                    );
                    const relevantSlice = nextFormIdx >= 0 ? afterSlice.slice(0, nextFormIdx) : afterSlice;
                    const submissionMsg = relevantSlice.find(
                      (after) =>
                        (after.metadata as Record<string, unknown> | null)?.type === "FORM_SUBMISSION" &&
                        (!((after.metadata as Record<string, unknown> | null)?.formTemplateId) ||
                          String((after.metadata as Record<string, unknown> | null)?.formTemplateId) === formTemplateIdStr)
                    );
                    const resolvedTicketId =
                      submittedFormMap[msg.id] ||
                      ((submissionMsg?.metadata as Record<string, unknown> | null)?.ticketId as string | undefined) ||
                      ((msg.metadata as Record<string, unknown> | null)?.ticketId as string | undefined);
                    const isFormSubmitted = Boolean(submittedFormMap[msg.id]) || Boolean(submissionMsg);
                    const isAnsweredPrompt = messages.slice(idx + 1).some(
                      (after) => after.senderType === "CUSTOMER" || after.senderType === "BOT"
                    );

                    return (
                      <div className="mt-2.5 p-3 rounded-xl bg-emerald-50/95 text-gray-900 border border-emerald-200 shadow-2xs space-y-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-gray-900 leading-tight">
                              {String((msg.metadata as Record<string, unknown>).formTitle || "Formulir Pengaduan")}
                            </p>
                            <span className="text-[10px] text-emerald-800 font-medium">
                              Formulir Resmi Tong Tji
                            </span>
                          </div>
                        </div>
                        {isFormSubmitted || isAnsweredPrompt ? (
                          <div className="space-y-1.5 w-full">
                            <div className="w-full py-2 px-3 bg-white/80 text-emerald-900 border border-emerald-300/80 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-center gap-1.5 select-none">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Formulir Selesai</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveFormModal({
                                  templateId: String((msg.metadata as Record<string, unknown>).formTemplateId),
                                  mode: "view",
                                  ticketId: resolvedTicketId,
                                })
                              }
                              className="w-full py-2 px-3 bg-white hover:bg-emerald-50 active:scale-98 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold shadow-2xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Lihat Data Pengaduan</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setActiveFormModal({
                                templateId: String((msg.metadata as Record<string, unknown>).formTemplateId),
                                mode: "fill",
                                messageId: msg.id,
                              })
                            }
                            className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Isi Formulir Sekarang</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* File/Document Attachments */}
                  {fileAttachments.length > 0 && (
                    <div
                      className={`${hasText ? "mt-2.5" : ""} flex flex-col gap-1.5 min-w-[220px] max-w-[280px]`}
                    >
                      {fileAttachments.map((file, i) => {
                        const isPdf =
                          /\.pdf(\?.*)?$/i.test(file.url) || file.mimeType?.includes("pdf");
                        const maskedUrl = getMaskedMediaUrl({
                          url: file.url,
                          fileName: file.fileName,
                          customerToken: token,
                        });

                        if (isPdf) {
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() =>
                                setPreviewPdf({
                                  url: file.url,
                                  fileName: file.fileName || "Dokumen.pdf",
                                  maskedUrl,
                                })
                              }
                              className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl transition-all shadow-2xs group cursor-pointer text-left ${
                                isMe
                                  ? "bg-white text-gray-900 border border-emerald-700/20 hover:bg-gray-50"
                                  : "bg-gray-50 text-gray-900 border border-gray-200 hover:bg-gray-100"
                              }`}
                            >
                              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-red-50 text-red-600">
                                <FileText className="w-5 h-5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-xs text-gray-900 truncate">
                                  {file.fileName || "Dokumen PDF"}
                                </p>
                                <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                                  {file.fileSize
                                    ? formatFileSize(file.fileSize)
                                    : "Dokumen PDF • Klik untuk Pratinjau"}
                                </p>
                              </div>
                              <div
                                className="w-7 h-7 rounded-lg bg-gray-100 group-hover:bg-red-50 text-gray-500 group-hover:text-red-600 flex items-center justify-center shrink-0 transition-colors"
                                title="Lihat Pratinjau Dokumen"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </div>
                            </button>
                          );
                        }

                        return (
                          <a
                            key={i}
                            href={`${maskedUrl}&download=true`}
                            download={file.fileName}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl transition-all shadow-2xs group cursor-pointer ${
                              isMe
                                ? "bg-white text-gray-900 border border-emerald-700/20 hover:bg-gray-50"
                                : "bg-gray-50 text-gray-900 border border-gray-200 hover:bg-gray-100"
                            }`}
                          >
                            <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-700">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-xs text-gray-900 truncate">
                                {file.fileName || "Dokumen"}
                              </p>
                              <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                                {file.fileSize
                                  ? formatFileSize(file.fileSize)
                                  : "File Lampiran"}
                              </p>
                            </div>
                            <div className="w-7 h-7 rounded-lg bg-gray-100 group-hover:bg-emerald-50 text-gray-500 group-hover:text-emerald-700 flex items-center justify-center shrink-0 transition-colors">
                              <Download className="w-3.5 h-3.5" />
                            </div>
                          </a>
                        );
                      })}
                    </div>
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

      {/* Bottom Composer */}
      {isSessionEnded ? (
        <footer className="bg-gray-50/95 border-t border-gray-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0 flex flex-col items-center justify-center text-center gap-2 select-none shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Sesi Percakapan Telah Selesai</span>
          </div>
          <p className="text-[11px] text-gray-500 max-w-xs">
            Terima kasih telah menghubungi Tong Tji Customer Care. Jika Anda membutuhkan bantuan lainnya, silakan mulai sesi baru.
          </p>
          <button
            type="button"
            onClick={handleStartNewSession}
            disabled={isStartingSession}
            className="mt-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 active:scale-98 rounded-xl transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isStartingSession ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memulai Sesi...</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Mulai Sesi Baru</span>
              </>
            )}
          </button>
        </footer>
      ) : (
        <footer className="bg-white border-t border-gray-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
          {consentPending && (
            <div>
              {!hasOpenOptionPrompt && renderConsentNotice("mb-2")}
              {/* Invisible bot check; shows a challenge only if Cloudflare needs a click */}
              {isCaptchaRequired && turnstileConfig && (
                <TurnstileWidget
                  key={turnstileKey}
                  appearance="interaction-only"
                  siteKey={turnstileConfig.siteKey}
                  onSuccess={(t) => {
                    turnstileTokenRef.current = t;
                    setInlineError(null);
                  }}
                  onExpire={() => {
                    turnstileTokenRef.current = null;
                  }}
                  onError={() => {
                    turnstileTokenRef.current = null;
                  }}
                />
              )}
            </div>
          )}
          {inlineError && (
            <p role="alert" className="mb-2 text-[11px] text-amber-700">
              {inlineError}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            {/* File Upload Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || isSending || consentPending}
              className="p-2 hover:bg-gray-100 text-gray-500 rounded-xl transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
              title={
                consentPending
                  ? "Pilih opsi atau kirim pesan terlebih dahulu untuk mengirim lampiran"
                  : "Kirim Foto / Dokumen"
              }
            >
              {isUploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
              ) : (
                <Paperclip className="w-5 h-5" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept="image/*,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileUpload(file);
                e.target.value = "";
              }}
            />

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ketik pesan Anda di sini..."
              disabled={isSending}
              className="flex-1 bg-gray-50 border border-gray-200 focus:border-emerald-600/40 focus:ring-1 focus:ring-emerald-600/20 focus:outline-none px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-gray-800 placeholder-gray-400 transition-all"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isSending}
              className="w-10 h-10 rounded-xl bg-[#15803d] hover:bg-[#166534] disabled:opacity-40 text-white flex items-center justify-center shadow-sm cursor-pointer shrink-0 transition-all"
              title="Kirim Pesan"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <SendHorizontal className="w-4 h-4 -ml-0.5" />
              )}
            </button>
          </form>
        </footer>
      )}

      {/* Lightbox Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-4 select-none"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-4xl max-h-[90vh] w-full flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute -top-10 right-0 p-1.5 text-white/80 hover:text-white rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
            <Image
              src={previewImage}
              alt="Preview"
              width={1200}
              height={800}
              unoptimized
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* PDF Pop-up Preview Modal */}
      {previewPdf && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 select-none"
          onClick={() => setPreviewPdf(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative w-full max-w-4xl h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3 bg-white border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-xs sm:text-sm text-gray-900 truncate max-w-xs sm:max-w-md">
                    {previewPdf.fileName}
                  </h3>
                  <p className="text-[10px] text-gray-400">Pratinjau Dokumen PDF</p>
                </div>
              </div>

              {/* Actions Header */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Subtle button to open in new tab with masked url */}
                <a
                  href={previewPdf.maskedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                  title="Buka di tab baru"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Buka di tab baru</span>
                </a>

                {/* Download button */}
                <a
                  href={`${previewPdf.maskedUrl}&download=true`}
                  download={previewPdf.fileName}
                  className="p-1.5 text-gray-700 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                  title="Unduh Dokumen"
                >
                  <Download className="w-4 h-4" />
                </a>

                {/* Close modal button */}
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                  title="Tutup (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Embedded PDF iframe */}
            <div className="flex-1 w-full bg-gray-100 relative">
              <iframe
                src={`${previewPdf.maskedUrl}#toolbar=1`}
                className="w-full h-full border-0"
                title={previewPdf.fileName}
              />
            </div>
          </div>
        </div>
      )}

      {/* Customer Form Intake Modal */}
      {activeFormModal && (
        <CustomerFormFillModal
          open={Boolean(activeFormModal)}
          onOpenChange={(open) => !open && setActiveFormModal(null)}
          templateId={activeFormModal.templateId}
          sessionToken={token}
          mode={activeFormModal.mode}
          ticketId={activeFormModal.ticketId}
          onSuccess={(ticket) => {
            if (activeFormModal.messageId && ticket?.id) {
              setSubmittedFormMap((prev) => ({
                ...prev,
                [activeFormModal.messageId!]: ticket.id,
              }));
            }
            setTimeout(() => scrollToBottom(true), 150);
          }}
        />
      )}
    </div>
  );
}
