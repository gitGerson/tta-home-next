import { Suspense } from "react";
import { Metadata } from "next";
import { DashboardView } from "@/modules/reports/components/DashboardView";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";

export const metadata: Metadata = {
  title: "Dashboard | Tong Tji CRM",
  description: "Performa penanganan komplain pelanggan, pemenuhan SLA, dan beban kerja agen",
};

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.dashboard}>
        <div className="w-full min-h-screen p-4 sm:p-6">
          <DashboardView />
        </div>
      </PermissionGuard>
    </Suspense>
  );
}
