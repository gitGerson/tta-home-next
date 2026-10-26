"use client";

import { useState, useEffect, memo } from "react";
import Image from "next/image";
import { Box, Flex, Text, Badge } from "@radix-ui/themes";
import { Clock, Bot, FileText, Download, X, ExternalLink } from "lucide-react";
import { getMaskedMediaUrl } from "../utils/media";
import type { MessageDTO } from "../types";

interface ChatMessageItemProps {
  message: MessageDTO;
  customerName: string;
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

function getInitials(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return "U";
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  customerName,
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

  if (message.senderType === "SYSTEM") {
    return (
      <Flex justify="center" my="2">
        <Box
          px="3"
          py="1"
          style={{
            borderRadius: "9999px",
            backgroundColor: "var(--gray-a3)",
            border: "1px solid var(--gray-a4)",
          }}
        >
          <Text size="1" color="gray" style={{ fontVariantNumeric: "tabular-nums" }}>
            {message.content} • {formatMessageTime(message.createdAt)}
          </Text>
        </Box>
      </Flex>
    );
  }

  const isAgent = message.senderType === "AGENT";
  const isBot = message.senderType === "BOT";
  const authorDisplay = isAgent
    ? message.senderName || "Agent"
    : isBot
      ? "Tong Tji Bot"
      : customerName;

  const isHtml = /<\/?[a-z][\s\S]*>/i.test(message.content);

  // Extract attachments from metadata or mediaUrl
  const metaAttachments = Array.isArray(
    (message.metadata as Record<string, unknown> | null)?.attachments
  )
    ? ((message.metadata as Record<string, unknown>).attachments as AttachmentItem[])
    : [];

  const hasMediaUrl = Boolean(message.mediaUrl);
  const isMediaImage =
    hasMediaUrl &&
    Boolean(
      message.mediaUrl!.match(
        /\.(jpeg|jpg|png|gif|webp|svg|bmp|avif)(\?.*)?$/i
      ) || message.mediaUrl!.startsWith("data:image/")
    );

  return (
    <>
      <Flex
        direction="column"
        align={isAgent ? "end" : "start"}
        mb="3"
        style={{
          width: "100%",
          contentVisibility: "auto",
          containIntrinsicSize: "auto 75px",
        }}
      >
        <Box
          px="3"
          py="2"
          style={{
            maxWidth: "78%",
            borderRadius: "14px",
            borderTopRightRadius: isAgent ? "4px" : "14px",
            borderTopLeftRadius: !isAgent ? "4px" : "14px",
            backgroundColor: isAgent ? "var(--jade-a2)" : "var(--color-surface)",
            border: isAgent ? "1px solid var(--jade-a5)" : "1px solid var(--gray-a4)",
            opacity: message.pending ? 0.72 : 1,
          }}
        >
          {/* Author Header */}
          <Flex align="center" gap="2" mb="1">
            <div
              style={{
                width: "24px",
                height: "24px",
                borderRadius: "9999px",
                backgroundColor: isAgent
                  ? "var(--jade-9)"
                  : isBot
                    ? "var(--blue-a3)"
                    : "var(--gray-a3)",
                color: isAgent ? "#ffffff" : isBot ? "var(--blue-11)" : "var(--gray-12)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "10px",
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              {isBot ? <Bot size={13} /> : getInitials(authorDisplay)}
            </div>

            <Flex direction="column" style={{ minWidth: 0 }}>
              <Flex align="center" gap="2">
                <Text size="1" weight="bold">
                  {authorDisplay}
                </Text>
                {isAgent && (
                  <Badge size="1" color="jade" variant="soft">
                    Agent
                  </Badge>
                )}
                {isBot && (
                  <Badge size="1" color="blue" variant="soft">
                    Bot
                  </Badge>
                )}
              </Flex>
              <Flex align="center" gap="1">
                <Text
                  size="1"
                  color="gray"
                  style={{ fontSize: "10px", fontVariantNumeric: "tabular-nums" }}
                >
                  {formatMessageTime(message.createdAt)}
                </Text>
                {message.pending && (
                  <Flex align="center" gap="1">
                    <Clock size={10} className="animate-spin" style={{ color: "var(--jade-11)" }} />
                    <Text size="1" style={{ fontSize: "10px", color: "var(--jade-11)" }}>
                      Sending...
                    </Text>
                  </Flex>
                )}
              </Flex>
            </Flex>
          </Flex>

          {/* Message Content */}
          {message.content && (
            <Box pt="1" style={{ wordBreak: "break-word" }}>
              {isHtml ? (
                <div
                  className="tiptap-content text-sm leading-relaxed break-words [&_strong]:font-bold [&_code]:bg-gray-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-sm [&_code]:font-mono [&_code]:text-emerald-700 [&_a]:text-[#15803d] [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: message.content }}
                />
              ) : (
                <Text size="2" style={{ whiteSpace: "pre-wrap" }}>
                  {message.content}
                </Text>
              )}
            </Box>
          )}

          {/* Single mediaUrl display if not already in metaAttachments */}
          {hasMediaUrl && isMediaImage && metaAttachments.length === 0 && (
            <div className="mt-2 overflow-hidden rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setPreviewImage(message.mediaUrl!)}
                className="block cursor-pointer focus:outline-none"
              >
                <Image
                  src={message.mediaUrl!}
                  alt="Chat media"
                  width={300}
                  height={200}
                  unoptimized
                  className="max-h-56 max-w-full rounded-xl object-contain hover:opacity-95 transition-opacity"
                />
              </button>
            </div>
          )}

          {/* Single mediaUrl document display if not image and not in metaAttachments */}
          {hasMediaUrl && !isMediaImage && metaAttachments.length === 0 && (() => {
            const fileName = message.mediaUrl!.split("/").pop()?.split("?")[0] || "Dokumen";
            const isPdf = /\.pdf(\?.*)?$/i.test(message.mediaUrl!);
            const maskedUrl = getMaskedMediaUrl({
              url: message.mediaUrl,
              fileName,
            });

            if (isPdf) {
              return (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPdf({
                        url: message.mediaUrl!,
                        fileName,
                        maskedUrl,
                      })
                    }
                    className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white/95 border border-red-200 hover:border-red-400 rounded-xl text-xs text-gray-800 transition-colors shadow-2xs group cursor-pointer max-w-xs text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      <span className="truncate max-w-[180px] font-medium">
                        {fileName}
                      </span>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-red-600 shrink-0 transition-colors" />
                  </button>
                </div>
              );
            }

            return (
              <div className="mt-2">
                <a
                  href={`${maskedUrl}&download=true`}
                  download={fileName}
                  className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white/90 border border-gray-200 hover:border-emerald-300 rounded-xl text-xs text-gray-800 transition-colors shadow-2xs group cursor-pointer max-w-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate max-w-[180px] font-medium">
                      {fileName}
                    </span>
                  </div>
                  <Download className="w-3.5 h-3.5 text-gray-400 group-hover:text-emerald-700 shrink-0 transition-colors" />
                </a>
              </div>
            );
          })()}

          {/* Attachments Chips list */}
          {metaAttachments.length > 0 && (
            <div className="mt-2 flex flex-col gap-1.5">
              {metaAttachments.map((att, idx) => {
                if (att.isImage) {
                  return (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-xl border border-gray-200 max-w-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewImage(att.url)}
                        className="block cursor-pointer focus:outline-none"
                      >
                        <Image
                          src={att.url}
                          alt={att.fileName || "Image attachment"}
                          width={260}
                          height={180}
                          unoptimized
                          className="max-h-52 w-auto rounded-xl object-contain hover:opacity-95 transition-opacity"
                        />
                      </button>
                    </div>
                  );
                }

                const isPdf =
                  /\.pdf(\?.*)?$/i.test(att.url) || att.mimeType?.includes("pdf");
                const fileName = att.fileName || "Lampiran";
                const maskedUrl = getMaskedMediaUrl({
                  url: att.url,
                  fileName,
                });

                if (isPdf) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setPreviewPdf({
                          url: att.url,
                          fileName,
                          maskedUrl,
                        })
                      }
                      className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white/95 border border-red-200 hover:border-red-400 rounded-xl text-xs text-gray-800 transition-colors shadow-2xs group cursor-pointer max-w-xs text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-red-600 shrink-0" />
                        <span className="truncate max-w-[180px] font-medium">
                          {fileName}
                        </span>
                        {att.fileSize ? (
                          <span className="text-[10px] text-gray-400 shrink-0">
                            {formatFileSize(att.fileSize)}
                          </span>
                        ) : null}
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-red-600 shrink-0 transition-colors" />
                    </button>
                  );
                }

                return (
                  <a
                    key={idx}
                    href={`${maskedUrl}&download=true`}
                    download={fileName}
                    className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white/90 border border-gray-200 hover:border-emerald-300 rounded-xl text-xs text-gray-800 transition-colors shadow-2xs group cursor-pointer max-w-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate max-w-[180px] font-medium">
                        {fileName}
                      </span>
                      {att.fileSize ? (
                        <span className="text-[10px] text-gray-400 shrink-0">
                          {formatFileSize(att.fileSize)}
                        </span>
                      ) : null}
                    </div>
                    <Download className="w-3.5 h-3.5 text-gray-400 group-hover:text-emerald-700 shrink-0 transition-colors" />
                  </a>
                );
              })}
            </div>
          )}
        </Box>
      </Flex>

      {/* Lightbox image preview modal */}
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
    </>
  );
});
