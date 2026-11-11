import { Suspense } from "react";
import type { Metadata } from "next";
import { turnstileService } from "@/modules/captcha/services/turnstile.service";
import { InboundStartCard } from "@/modules/conversations/components/InboundStartCard";

export const metadata: Metadata = {
  title: "Mulai Chat • Tong Tji Customer Care",
  description: "Layanan Customer Care resmi Tong Tji",
  manifest: null,
  robots: { index: false, follow: false },
};

interface InboundStartPageProps {
  searchParams: Promise<{ ref?: string | string[] }>;
}

async function InboundStartContent({ searchParams }: InboundStartPageProps) {
  const { ref } = await searchParams;
  const refSource = typeof ref === "string" ? ref.slice(0, 120) : null;

  return (
    <InboundStartCard turnstileSiteKey={turnstileService.getSiteKey()} refSource={refSource} />
  );
}

/**
 * Landing page for new web-chat visitors (no database writes on render).
 * The conversation is created only by startInboundChatAction.
 */
export default function InboundStartPage(props: InboundStartPageProps) {
  return (
    <main className="min-h-[100dvh] bg-[#f8fafc] flex flex-col items-center justify-center p-4 font-sans">
      <Suspense
        fallback={
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        }
      >
        <InboundStartContent {...props} />
      </Suspense>
    </main>
  );
}
