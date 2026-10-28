import { Metadata } from "next";
import { DashboardView } from "@/modules/reports/components/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard | Tong Tji CRM",
  description: "Performa penanganan komplain pelanggan, pemenuhan SLA, dan beban kerja agen",
};

export default function HomePage() {
  return (
    <div className="w-full min-h-screen p-4 sm:p-6">
      <DashboardView />
    </div>
  );
}
