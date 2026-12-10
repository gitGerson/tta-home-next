import { Suspense } from "react";
import { ChatbotWorkspace } from "@/modules/chatbot/components/ChatbotWorkspace";
import { PermissionGuard } from "@/modules/rbac/components/PermissionGuard";
import { ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";

export const metadata = {
  title: "Chatbot Conversations | Tong Tji CRM",
  description: "Visual canvas conversation builder and chatbot runtime configuration",
};

export default function ChatbotPage() {
  return (
    <Suspense fallback={null}>
      <PermissionGuard anyOf={ROUTE_PERMISSIONS.chatbot}>
        <ChatbotWorkspace />
      </PermissionGuard>
    </Suspense>
  );
}
