import { Suspense } from "react";
import { Metadata } from "next";
import { TicketsWorkspace } from "@/modules/tickets/components/TicketsWorkspace";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";

export const metadata: Metadata = {
  title: "Tickets | Tong Tji CRM",
  description: "Customer complaint tracking, tickets, and escalation management",
};

export default function TicketsPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.tickets}>
        <TicketsWorkspace />
      </PermissionGuard>
    </Suspense>
  );
}
