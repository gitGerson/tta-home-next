import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";
import { shortLinkService } from "@/modules/short-links/services/short-link.service";
import { ShortLinksWorkspace } from "@/modules/short-links/components/ShortLinksWorkspace";

export const metadata: Metadata = {
  title: "Short Links | Tong Tji App",
  description: "Manage short links, click analytics, and QR codes",
};

async function ShortLinksContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [canReadAll, canManage, canDelete] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.SHORT_LINKS_READ_ALL),
    hasPermission(session.userId, PERMISSIONS.SHORT_LINKS_MANAGE),
    hasPermission(session.userId, PERMISSIONS.SHORT_LINKS_DELETE),
  ]);

  const data = await shortLinkService.list({
    userId: session.userId,
    canReadAll,
    status: "all",
    trash: false,
  });

  return (
    <ShortLinksWorkspace
      initialItems={data.items}
      initialTrashCount={data.trashCount}
      canManage={canManage}
      canDelete={canDelete}
    />
  );
}

export default function ShortLinksPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.shortLinks}>
        <ShortLinksContent />
      </PermissionGuard>
    </Suspense>
  );
}
