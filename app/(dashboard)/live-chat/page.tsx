import { Suspense } from "react";
import { LiveChatWorkspace } from "@/modules/conversations/components/LiveChatWorkspace";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";

export default function LiveChatPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.liveChat}>
        <LiveChatWorkspace />
      </PermissionGuard>
    </Suspense>
  );
}
