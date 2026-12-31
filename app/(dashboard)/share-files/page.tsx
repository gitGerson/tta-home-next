import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";
import { shareFileService } from "@/modules/share-files/services/share-file.service";
import { ShareFilesWorkspace } from "@/modules/share-files/components/ShareFilesWorkspace";

export const metadata: Metadata = {
  title: "Share Files | Tong Tji App",
  description: "Upload and share files via short /f/ links and QR codes",
};

async function ShareFilesContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [canReadAll, canManage, canDelete] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.SHARE_FILES_READ_ALL),
    hasPermission(session.userId, PERMISSIONS.SHARE_FILES_MANAGE),
    hasPermission(session.userId, PERMISSIONS.SHARE_FILES_DELETE),
  ]);

  const data = await shareFileService.list({
    userId: session.userId,
    canReadAll,
    status: "all",
    trash: false,
  });

  return (
    <ShareFilesWorkspace
      initialItems={data.items}
      initialTrashCount={data.trashCount}
      canManage={canManage}
      canDelete={canDelete}
    />
  );
}

export default function ShareFilesPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.shareFiles}>
        <ShareFilesContent />
      </PermissionGuard>
    </Suspense>
  );
}
