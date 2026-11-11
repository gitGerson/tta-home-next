"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw, AlertCircle } from "lucide-react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          "error-callback"?: (errorCode?: string) => void;
          "expired-callback"?: () => void;
          "before-interactive-callback"?: () => void;
          "after-interactive-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
          size?: "normal" | "compact" | "flexible";
          appearance?: "always" | "execute" | "interaction-only";
          action?: string;
          retry?: "auto" | "never";
          "response-field"?: boolean;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    onloadTurnstileCallback?: () => void;
  }
}

interface TurnstileWidgetProps {
  siteKey: string;
  onSuccess: (token: string) => void;
  onError?: () => void;
  onExpire?: () => void;
  /**
   * "always" (default): visible widget in a framed box.
   * "interaction-only": invisible unless Cloudflare needs the visitor to click;
   * no frame or loading text, so a passed check leaves nothing on screen.
   */
  appearance?: "always" | "interaction-only";
}

export function TurnstileWidget({
  siteKey,
  onSuccess,
  onError,
  onExpire,
  appearance = "always",
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const onExpireRef = useRef(onExpire);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isInteractive, setIsInteractive] = useState(false);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
    onExpireRef.current = onExpire;
  }, [onSuccess, onError, onExpire]);

  useEffect(() => {
    let ignore = false;

    const renderWidget = () => {
      if (ignore || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      try {
        containerRef.current.innerHTML = "";
        const id = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: "light",
          size: "flexible",
          appearance,
          action: "customer_consent",
          retry: "auto",
          "response-field": false,
          callback: (token: string) => {
            if (!ignore) {
              setHasError(false);
              onSuccessRef.current(token);
            }
          },
          "error-callback": (errorCode?: string) => {
            console.warn("[Turnstile] Challenge error code:", errorCode);
            if (!ignore) {
              setHasError(true);
              onErrorRef.current?.();
            }
          },
          "expired-callback": () => {
            if (!ignore) {
              onExpireRef.current?.();
            }
          },
          "before-interactive-callback": () => {
            if (!ignore) setIsInteractive(true);
          },
          "after-interactive-callback": () => {
            if (!ignore) setIsInteractive(false);
          },
        });
        widgetIdRef.current = id;
        setIsLoaded(true);
      } catch (err) {
        console.error("Turnstile render error:", err);
        if (!ignore) setHasError(true);
      }
    };

    if (typeof window !== "undefined") {
      if (window.turnstile) {
        renderWidget();
      } else {
        const existingScript = document.getElementById("cf-turnstile-script");
        if (!existingScript) {
          const script = document.createElement("script");
          script.id = "cf-turnstile-script";
          script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
          script.async = true;
          script.defer = true;
          script.onload = () => {
            if (!ignore) renderWidget();
          };
          script.onerror = () => {
            if (!ignore) {
              setHasError(true);
              onErrorRef.current?.();
            }
          };
          document.head.appendChild(script);
        } else {
          existingScript.addEventListener("load", renderWidget);
        }
      }
    }

    return () => {
      ignore = true;
      const existingScript = document.getElementById("cf-turnstile-script");
      if (existingScript) {
        existingScript.removeEventListener("load", renderWidget);
      }
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, appearance]);

  const handleRetry = () => {
    setHasError(false);
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // ignore
      }
    }
  };

  if (appearance === "interaction-only") {
    return (
      <div className={`w-full ${hasError || isInteractive ? "pb-2" : ""}`}>
        {hasError && (
          <div className="flex items-center gap-2 text-[11px] text-amber-700">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Verifikasi keamanan gagal.</span>
            <button
              type="button"
              onClick={handleRetry}
              className="flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Coba Lagi</span>
            </button>
          </div>
        )}
        {/* Cloudflare renders a visible challenge here only when interaction is required */}
        <div ref={containerRef} className="w-full flex justify-center empty:hidden" />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center justify-center min-h-[66px] bg-slate-50/50 rounded-xl p-2 border border-slate-200/80">
      {!isLoaded && !hasError && (
        <div className="flex items-center gap-2 text-slate-400 text-xs py-2">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Memuat verifikasi keamanan...</span>
        </div>
      )}

      {hasError && (
        <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200/80 my-1">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Verifikasi captcha gagal.</span>
          <button
            type="button"
            onClick={handleRetry}
            className="flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 underline ml-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      <div ref={containerRef} className="w-full flex justify-center" />
    </div>
  );
}
