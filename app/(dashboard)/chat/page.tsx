import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";
import { chatService } from "@/modules/chat/services/chat.service";
import { ChatWorkspace } from "@/modules/chat/components/ChatWorkspace";

export const metadata: Metadata = {
  title: "Chat | Tong Tji App",
  description: "Internal 1-on-1 user messaging",
};

async function ChatPageContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [canSend, initialConversations] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.CHAT_SEND),
    chatService.listConversations(session.userId),
  ]);

  return (
    <ChatWorkspace
      currentUserId={session.userId}
      canSend={canSend}
      initialConversations={initialConversations}
    />
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.chat}>
        <ChatPageContent />
      </PermissionGuard>
    </Suspense>
  );
}
