"use client";

import { useState, useTransition } from "react";
import { Loader2, MessageCircle, AlertCircle } from "lucide-react";
import { TurnstileWidget } from "@/modules/captcha/components/TurnstileWidget";
import { startInboundChatAction } from "../actions";

interface InboundStartCardProps {
  turnstileSiteKey: string;
  refSource: string | null;
}

/**
 * Human gate in front of web-chat room creation: the room is only created
 * when a visitor clicks "Mulai Chat" (after Turnstile when configured).
 */
export function InboundStartCard({ turnstileSiteKey, refSource }: InboundStartCardProps) {
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const captchaRequired = Boolean(turnstileSiteKey);
  const canStart = !isPending && (!captchaRequired || Boolean(turnstileToken));

  const handleStart = () => {
    if (!canStart) return;
    setErrorMessage(null);
    startTransition(async () => {
      // On success the action redirects to the chat; only failures return here
      const res = await startInboundChatAction({
        turnstileToken: turnstileToken || undefined,
        ref: refSource,
      });
      if (res && !res.success) {
        setErrorMessage(res.message);
        setTurnstileToken(null);
      }
    });
  };

  return (
    <div className="bg-white rounded-3xl p-8 shadow-xl border border-gray-100 max-w-md w-full flex flex-col items-center gap-4 text-center">
      <div
        aria-hidden="true"
        className="w-16 h-16 rounded-full bg-emerald-50 text-[#15803d] font-semibold text-xl flex items-center justify-center border border-emerald-100 shadow-inner"
      >
        TT
      </div>
      <h1 className="text-xl font-semibold text-gray-900">Tong Tji Customer Care</h1>
      <p className="text-sm text-gray-500 leading-relaxed">
        Ada pertanyaan atau keluhan tentang produk dan layanan kami? Mulai percakapan dengan tim
        Customer Care Tong Tji.
      </p>

      {errorMessage && (
        <div
          role="alert"
          className="w-full flex items-start gap-2 p-3 rounded-2xl bg-red-50 border border-red-100 text-left text-xs text-red-700"
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {captchaRequired && (
        <div className="w-full flex justify-center min-h-[65px]">
          <TurnstileWidget
            siteKey={turnstileSiteKey}
            onSuccess={(token) => setTurnstileToken(token)}
            onExpire={() => setTurnstileToken(null)}
            onError={() => setTurnstileToken(null)}
          />
        </div>
      )}

      <button
        type="button"
        onClick={handleStart}
        disabled={!canStart}
        aria-busy={isPending}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803d] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none"
      >
        {isPending ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
        {isPending ? "Menyiapkan percakapan..." : "Mulai Chat"}
      </button>

      <div className="mt-2 p-3 bg-gray-50 border border-gray-100 rounded-2xl text-[11px] text-gray-400 w-full">
        Tong Tji Customer Care • Layanan Resmi
      </div>
    </div>
  );
}
