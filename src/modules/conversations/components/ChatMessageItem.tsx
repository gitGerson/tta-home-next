"use client";

import { useState, useEffect, memo } from "react";
import Image from "next/image";
import { Clock, Bot, FileText, Download, X, ExternalLink, Loader2, CheckCircle2 } from "lucide-react";
import { getMaskedMediaUrl } from "../utils/media";
import { sanitizeHtml } from "@/lib/sanitize";
import type { MessageDTO } from "../types";

export interface SubmittedTicketRef {
  ticketId: string;
  ticketNumber?: string;
}

interface ChatMessageItemProps {
  message: MessageDTO;
  customerName: string;
  submittedTicket?: SubmittedTicketRef | null;
  openingTicketId?: string | null;
  onOpenTicket?: (ticketId: string) => void;
}

interface AttachmentItem {
  url: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  isImage?: boolean;
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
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

function parseAttachments(msg: MessageDTO): AttachmentItem[] {
  const meta = msg.metadata as Record<string, unknown> | null;
  const list: AttachmentItem[] = [];

  if (Array.isArray(meta?.attachments)) {
    for (const a of meta.attachments as AttachmentItem[]) {
      if (a?.url) {
        const isImg =
          a.isImage ??
          Boolean(
            a.url.match(/\.(jpeg|jpg|png|gif|webp|svg|bmp|avif)(\?.*)?$/i) ||
            a.mimeType?.startsWith("image/") ||
            a.url.startsWith("data:image/")
          );
        list.push({ ...a, isImage: isImg });
      }
    }
  }

  if (msg.mediaUrl && !list.some((a) => a.url === msg.mediaUrl)) {
    const isImg = Boolean(
      msg.mediaUrl.match(/\.(jpeg|jpg|png|gif|webp|svg|bmp|avif)(\?.*)?$/i) ||
      msg.mediaUrl.startsWith("data:image/")
    );
    const fileName = msg.mediaUrl.split("/").pop()?.split("?")[0] || (isImg ? "Gambar" : "Dokumen");
    list.push({
      url: msg.mediaUrl,
      fileName,
      isImage: isImg,
    });
  }

  return list;
}

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  customerName,
  submittedTicket,
  openingTicketId,
  onOpenTicket,
}: ChatMessageItemProps) {
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{
    url: string;
    fileName: string;
    maskedUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!previewImage && !previewPdf) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewImage(null);
        setPreviewPdf(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewImage, previewPdf]);

  // System status / event notification pill
  if (message.senderType === "SYSTEM") {
    const sysMeta = (message.metadata as Record<string, unknown> | null) || null;
    const sysTicketId =
      (typeof sysMeta?.ticketId === "string" ? sysMeta.ticketId : null) ||
      submittedTicket?.ticketId ||
      null;
    const isFormSubmission =
      sysMeta?.type === "FORM_SUBMISSION" || Boolean(sysTicketId);
    const isOpeningThisTicket = Boolean(sysTicketId && openingTicketId === sysTicketId);

    return (
      <div className="flex justify-center my-2 select-none">
        <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3 py-1 bg-gray-200/80 border border-gray-300/60 rounded-full text-[11px] text-gray-600 font-sans">
          <span>
            {message.content} • {formatMessageTime(message.createdAt)}
          </span>
          {isFormSubmission && sysTicketId && onOpenTicket && (
            <button
              type="button"
              disabled={isOpeningThisTicket}
              onClick={() => onOpenTicket(sysTicketId)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[10px] font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              {isOpeningThisTicket ? (
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
              ) : (
                <ExternalLink className="w-2.5 h-2.5" />
              )}
              <span>Lihat Tiket</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isAgent = message.senderType === "AGENT";
  const isBot = message.senderType === "BOT";
  const authorDisplay = isAgent
    ? message.senderName || "Anda (Agent)"
    : isBot
      ? "Tong Tji Bot"
      : customerName;

  const isHtml = /<\/?[a-z][\s\S]*>/i.test(message.content);
  const attachments = parseAttachments(message);
  const hasText = Boolean(message.content && message.content.trim().length > 0);
  const imageAttachments = attachments.filter((a) => a.isImage);
  const fileAttachments = attachments.filter((a) => !a.isImage);

  const isImageOnly = !hasText && imageAttachments.length > 0 && fileAttachments.length === 0;
  const isFileOnly = !hasText && fileAttachments.length > 0 && imageAttachments.length === 0;

  return (
    <>
      <div
        className={`flex flex-col mb-3 ${
          isAgent ? "items-end" : "items-start"
        } [content-visibility:auto] [contain-intrinsic-size:auto_75px]`}
      >
        {/* Author & Timestamp Header */}
        <div
          className={`flex items-center gap-1.5 mb-1 px-1 text-[11px] text-gray-500 select-none ${
            isAgent ? "flex-row-reverse" : "flex-row"
          }`}
        >
          <span className="font-semibold text-gray-700">{authorDisplay}</span>
          <span>•</span>
          <span className="font-mono text-[10px] tabular-nums text-gray-400">
            {formatMessageTime(message.createdAt)}
          </span>
          {isAgent && (
            <span className="bg-emerald-50 text-emerald-700 text-[10px] font-medium px-1.5 py-0.2 rounded border border-emerald-100">
              Agent
            </span>
          )}
          {isBot && (
            <span className="bg-blue-50 text-blue-700 text-[10px] font-medium px-1.5 py-0.2 rounded border border-blue-100 flex items-center gap-1">
              <Bot className="w-3 h-3" />
              Bot
            </span>
          )}
          {message.pending && (
            <span className="flex items-center gap-1 text-[10px] text-emerald-600">
              <Clock className="w-3 h-3 animate-spin" />
              Mengirim...
            </span>
          )}
        </div>

        {/* 1. Image-only Card */}
        {isImageOnly && (
          <div className="flex flex-col gap-2 max-w-sm sm:max-w-md">
            {imageAttachments.map((img, i) => (
              <div
                key={i}
                className="rounded-2xl overflow-hidden border border-gray-200/90 shadow-2xs relative group bg-gray-100"
              >
                <button
                  type="button"
                  onClick={() => setPreviewImage(img.url)}
                  className="block cursor-pointer focus:outline-none"
                  title="Klik untuk memperbesar gambar"
                >
                  <Image
                    src={img.url}
                    alt={img.fileName || "Foto lampiran"}
                    width={400}
                    height={300}
                    unoptimized
                    className="max-h-72 w-auto object-contain transition-transform group-hover:scale-[1.01]"
                  />
                </button>
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-mono tabular-nums shadow-xs">
                  {formatMessageTime(message.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 2. File-only Card */}
        {isFileOnly && (
          <div className="flex flex-col gap-2 w-full max-w-xs sm:max-w-sm">
            {fileAttachments.map((file, i) => {
              const isPdf =
                /\.pdf(\?.*)?$/i.test(file.url) || file.mimeType?.includes("pdf");
              const maskedUrl = getMaskedMediaUrl({
                url: file.url,
                fileName: file.fileName,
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
                      isAgent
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
                        <span>{file.fileSize ? formatFileSize(file.fileSize) : "Dokumen PDF"}</span>
                        <span>•</span>
                        <span className="text-emerald-700 font-sans font-medium">Pratinjau</span>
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
                    isAgent
                      ? "rounded-tr-xs border border-emerald-600/30 bg-white hover:border-emerald-600/60 hover:bg-emerald-50/25"
                      : "rounded-tl-xs border border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/80"
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-600 border border-emerald-100 group-hover:scale-105 transition-transform">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-xs sm:text-[13px] text-gray-900 truncate">
                      {file.fileName || "Lampiran Dokumen"}
                    </p>
                    <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                      {file.fileSize ? formatFileSize(file.fileSize) : "Unduh Dokumen"}
                    </p>
                  </div>
                  <div
                    className="w-8 h-8 rounded-lg bg-gray-50 group-hover:bg-emerald-50 text-gray-400 group-hover:text-emerald-600 flex items-center justify-center shrink-0 transition-colors shadow-2xs border border-gray-200/60"
                    title="Unduh Dokumen"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </div>
                </a>
              );
            })}
          </div>
        )}

        {/* 3. Text Message Bubble (and mixed attachments) */}
        {(!isImageOnly && !isFileOnly) && (
          <div
            className={`max-w-[85%] sm:max-w-[75%] p-3.5 rounded-2xl shadow-xs transition-opacity ${
              message.pending ? "opacity-75" : ""
            } ${
              isAgent
                ? "bg-[#15803d] text-white rounded-tr-xs"
                : isBot
                  ? "bg-emerald-50/60 text-gray-900 border border-emerald-100/90 rounded-tl-xs"
                  : "bg-white text-gray-900 border border-gray-200/90 rounded-tl-xs"
            }`}
          >
            {/* Text Body */}
            {hasText && (
              <div
                className={`text-xs sm:text-[13px] leading-relaxed break-words ${
                  isAgent ? "text-white" : "text-gray-900"
                }`}
              >
                {isHtml ? (
                  <div
                    className={`tiptap-content break-words [&_strong]:font-bold [&_em]:italic [&_u]:underline [&_s]:line-through [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-sm [&_code]:font-mono ${
                      isAgent
                        ? "text-white [&_p]:text-white [&_span]:text-white [&_strong]:text-white [&_em]:text-white [&_code]:bg-emerald-800/60 [&_code]:text-emerald-100 [&_a]:text-emerald-100 [&_a]:underline hover:[&_a]:text-white"
                        : "[&_code]:bg-gray-100 [&_code]:text-emerald-700 [&_a]:text-[#15803d] [&_a]:underline [&_a]:font-medium hover:[&_a]:text-emerald-800"
                    }`}
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(message.content) }}
                  />
                ) : (
                  <p className={`whitespace-pre-wrap ${isAgent ? "text-white" : ""}`}>
                    {message.content}
                  </p>
                )}
              </div>
            )}

            {/* Embedded Images inside Mixed Bubble */}
            {imageAttachments.length > 0 && (
              <div className={`flex flex-col gap-2 ${hasText ? "mt-2.5 pt-2 border-t border-white/20" : ""}`}>
                {imageAttachments.map((img, i) => (
                  <div key={i} className="rounded-xl overflow-hidden border border-black/10 bg-black/5">
                    <button
                      type="button"
                      onClick={() => setPreviewImage(img.url)}
                      className="block cursor-pointer focus:outline-none"
                    >
                      <Image
                        src={img.url}
                        alt={img.fileName || "Foto lampiran"}
                        width={320}
                        height={240}
                        unoptimized
                        className="max-h-60 w-auto object-contain hover:opacity-95 transition-opacity"
                      />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Form Request Intake Card */}
            {Boolean((message.metadata as Record<string, unknown> | null)?.formTemplateId) && (() => {
              const isOpeningCardTicket = Boolean(
                submittedTicket?.ticketId && openingTicketId === submittedTicket.ticketId
              );
              return (
                <div className="mt-2.5 p-3 rounded-xl bg-white text-gray-900 border border-emerald-200 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-gray-900 leading-tight truncate">
                          {String((message.metadata as Record<string, unknown>).formTitle || "Customer Intake Form")}
                        </p>
                        <span className="text-[10px] text-gray-400 font-mono">
                          #{String((message.metadata as Record<string, unknown>).formCode || "form")}
                        </span>
                      </div>
                    </div>
                    {submittedTicket ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Submitted</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        Form Sent
                      </span>
                    )}
                  </div>

                  {submittedTicket && onOpenTicket && (
                    <button
                      type="button"
                      disabled={isOpeningCardTicket}
                      onClick={() => onOpenTicket(submittedTicket.ticketId)}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isOpeningCardTicket ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ExternalLink className="w-3.5 h-3.5" />
                      )}
                      <span>
                        Lihat Data Pengaduan
                        {submittedTicket.ticketNumber ? ` (#${submittedTicket.ticketNumber})` : ""}
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Embedded Files inside Mixed Bubble */}
            {fileAttachments.length > 0 && (
              <div className={`flex flex-col gap-2 ${hasText ? "mt-2.5 pt-2 border-t border-white/20" : ""}`}>
                {fileAttachments.map((file, i) => {
                  const isPdf =
                    /\.pdf(\?.*)?$/i.test(file.url) || file.mimeType?.includes("pdf");
                  const maskedUrl = getMaskedMediaUrl({
                    url: file.url,
                    fileName: file.fileName,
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
                          isAgent
                            ? "bg-white/10 text-white border border-white/20 hover:bg-white/15"
                            : "bg-gray-50 text-gray-900 border border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-red-50 text-red-600">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-xs truncate">
                            {file.fileName || "Dokumen PDF"}
                          </p>
                          <p className={`text-[10px] font-mono mt-0.5 ${isAgent ? "text-emerald-100/80" : "text-gray-500"}`}>
                            {file.fileSize ? formatFileSize(file.fileSize) : "Dokumen PDF • Klik untuk Pratinjau"}
                          </p>
                        </div>
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isAgent
                            ? "bg-white/10 group-hover:bg-white/20 text-white"
                            : "bg-gray-100 group-hover:bg-red-50 text-gray-500 group-hover:text-red-600"
                        }`}>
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
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl transition-all shadow-2xs group cursor-pointer text-left ${
                        isAgent
                          ? "bg-white/10 text-white border border-white/20 hover:bg-white/15"
                          : "bg-gray-50 text-gray-900 border border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-emerald-50 text-emerald-600">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-xs truncate">
                          {file.fileName || "Lampiran Dokumen"}
                        </p>
                        <p className={`text-[10px] font-mono mt-0.5 ${isAgent ? "text-emerald-100/80" : "text-gray-500"}`}>
                          {file.fileSize ? formatFileSize(file.fileSize) : "Unduh Dokumen"}
                        </p>
                      </div>
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        isAgent
                          ? "bg-white/10 group-hover:bg-white/20 text-white"
                          : "bg-gray-100 group-hover:bg-emerald-50 text-gray-500 group-hover:text-emerald-700"
                      }`}>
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

      {/* Lightbox Image Preview Modal */}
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
              title="Tutup (Esc)"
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
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 select-none"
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

                <a
                  href={`${previewPdf.maskedUrl}&download=true`}
                  download={previewPdf.fileName}
                  className="p-1.5 text-gray-700 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                  title="Unduh Dokumen"
                >
                  <Download className="w-4 h-4" />
                </a>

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
    </>
  );
});
