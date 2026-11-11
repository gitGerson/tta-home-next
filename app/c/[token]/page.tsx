import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { conversationService } from "@/modules/conversations/services/conversation.service";
import { CustomerChatView } from "@/modules/conversations/components/CustomerChatView";
import { headers } from "next/headers";
import { checkRateLimit, getClientIp } from "@/infrastructure/redis/rate-limiter";

// Customer-facing: no CRM branding, no agent PWA manifest, never indexed
export const metadata: Metadata = {
  title: "Tong Tji Customer Care",
  description: "Layanan Customer Care resmi Tong Tji",
  manifest: null,
  robots: { index: false, follow: false },
};

interface CustomerChatPageProps {
  params: Promise<{ token: string }>;
}

async function CustomerChatContent({ params }: CustomerChatPageProps) {
  const { token } = await params;

  const headerList = await headers();
  const clientIp = getClientIp(headerList);

  const rateLimit = await checkRateLimit({
    key: `chat:${clientIp}`,
    limit: 60,
    windowSeconds: 60,
  });

  if (!rateLimit.success) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4 font-sans text-center">
        <div className="bg-white rounded-3xl p-8 shadow-xl border border-gray-100 max-w-md w-full flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 font-bold text-xl flex items-center justify-center border border-amber-100 shadow-inner">
            ⏳
          </div>
          <h1 className="text-xl font-bold text-gray-900">Terlalu Banyak Permintaan</h1>
          <p className="text-xs text-gray-500 leading-relaxed">
            Sistem mendeteksi terlalu banyak permintaan dari perangkat Anda. Silakan tunggu sekitar{" "}
            {rateLimit.resetSeconds} detik sebelum memuat ulang halaman ini.
          </p>
          <div className="mt-2 p-3 bg-gray-50 border border-gray-100 rounded-2xl text-[11px] text-gray-400 w-full">
            Tong Tji Customer Care • Perlindungan Keamanan
          </div>
        </div>
      </div>
    );
  }

  if (!token || token.trim().length === 0) {
    notFound();
  }

  const data = await conversationService.getCustomerChatData(token.trim());

  if (!data) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4 font-sans text-center">
        <div className="bg-white rounded-3xl p-8 shadow-xl border border-gray-100 max-w-md w-full flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-[#15803d] font-bold text-xl flex items-center justify-center border border-emerald-100 shadow-inner">
            TT
          </div>
          <h1 className="text-xl font-bold text-gray-900">Sesi Tidak Ditemukan</h1>
          <p className="text-xs text-gray-500 leading-relaxed">
            Tautan web-chat ini tidak valid atau telah berakhir. Untuk memulai sesi baru, silakan hubungi
            kembali WhatsApp Customer Care resmi Tong Tji.
          </p>
          <div className="mt-2 p-3 bg-gray-50 border border-gray-100 rounded-2xl text-[11px] text-gray-400 w-full">
            Tong Tji Customer Care • Layanan Resmi
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="w-full h-[100dvh] max-h-[100dvh] overflow-hidden bg-[#f8fafc]">
      <CustomerChatView token={token.trim()} initialData={data} />
    </main>
  );
}

export default function CustomerChatPage({ params }: CustomerChatPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <CustomerChatContent params={params} />
    </Suspense>
  );
}

