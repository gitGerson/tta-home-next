import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUserPermissions } from "@/lib/access";
import { hasAnyPerm, ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";
import { chatService } from "@/modules/chat/services/chat.service";
import {
  FloatingChatDock,
  FloatingChatLeftButton,
} from "@/modules/chat/components/FloatingChatDock";
import { ChatDockProvider } from "@/modules/chat/components/ChatDockContext";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarProvider } from "@/components/layout/SidebarContext";
import { Box, Flex } from "@radix-ui/themes";

// Agent PWA (installable CRM app) — CRM surfaces only
export const metadata: Metadata = {
  manifest: "/favicon/site.webmanifest",
};

async function SessionGuard({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const permissions = await getUserPermissions(session.userId);
  const canUseChat = hasAnyPerm(permissions, ROUTE_PERMISSIONS.chat);
  const canSendChat = permissions.includes(PERMISSIONS.CHAT_SEND);
  const initialUnreadChatCount = canUseChat
    ? await chatService.getTotalUnreadCount(session.userId)
    : 0;

  return (
    <SidebarProvider>
      <ChatDockProvider initialUnreadCount={initialUnreadChatCount}>
        <Flex
          style={{
            height: "100dvh",
            maxHeight: "100dvh",
            width: "100%",
            overflow: "hidden",
            backgroundColor: "var(--gray-1)",
          }}
        >
          <Sidebar
            userId={session.userId}
            permissions={permissions}
          />
          <Box
            style={{
              flex: 1,
              minWidth: 0,
              height: "100dvh",
              overflowY: "auto",
              backgroundColor: "var(--gray-1)",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <Box style={{ flex: 1, minWidth: 0 }}>{children}</Box>
            {canUseChat && <FloatingChatLeftButton />}
          </Box>
          {canUseChat && (
            <FloatingChatDock
              currentUserId={session.userId}
              canSend={canSendChat}
            />
          )}
        </Flex>
      </ChatDockProvider>
    </SidebarProvider>
  );
}

export default function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={null}>
      <SessionGuard>{children}</SessionGuard>
    </Suspense>
  );
}

