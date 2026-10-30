"use client";

import { Loader2, X, CheckCircle2 } from "lucide-react";
import { sanitizeHtml } from "@/lib/sanitize";
import type { TncConfigDTO } from "../types";
import { DEFAULT_TNC_CONFIG } from "../services/tnc.service";

interface CustomerTncModalProps {
  config?: TncConfigDTO | null;
  mode?: "consent" | "preview";
  isSubmitting?: boolean;
  onAccept?: () => void;
  onClose?: () => void;
}

export function CustomerTncModal({
  config,
  mode = "consent",
  isSubmitting = false,
  onAccept,
  onClose,
}: CustomerTncModalProps) {
  const tnc = config || DEFAULT_TNC_CONFIG;
  const title = tnc.title?.trim() || "Syarat & Ketentuan";
  const contentHtml = tnc.contentHtml?.trim() || DEFAULT_TNC_CONFIG.contentHtml;
  const acceptLabel =
    tnc.acceptButtonLabel?.trim() || DEFAULT_TNC_CONFIG.acceptButtonLabel;

  return (
    <div
      className="absolute inset-0 z-30 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3.5 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-tnc-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 max-w-md w-full h-[min(94%,560px)] max-h-[min(94%,560px)] flex flex-col overflow-hidden animate-fadeIn">
        {/* Minimal Centered Title Bar */}
        <div className="relative px-4 py-3.5 border-b border-slate-100 flex items-center justify-center shrink-0">
          <h2
            id="customer-tnc-title"
            className="text-sm sm:text-[15px] font-bold text-slate-900 leading-tight text-center"
          >
            {title}
          </h2>

          {mode === "preview" && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
              title="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Rich Document Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 bg-slate-50/75">
          <div className="bg-white rounded-xl border border-slate-200/80 p-3 shadow-2xs">
            <div
              className="tnc-customer-prose text-xs leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(contentHtml) }}
            />
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-4 py-2.5 bg-white border-t border-slate-200/80 shrink-0 space-y-1.5">
          {mode === "consent" ? (
            <>
              <p className="text-[10.5px] text-slate-500 text-center leading-tight">
                Setujui S&amp;K di atas untuk memulai sesi percakapan.
              </p>
              <button
                type="button"
                onClick={onAccept}
                disabled={isSubmitting}
                className="w-full py-2 px-4 bg-[#15803d] hover:bg-[#166534] active:scale-[0.99] disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{acceptLabel}</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Disetujui untuk sesi ini
              </span>
              <button
                type="button"
                onClick={onClose}
                className="py-1.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
