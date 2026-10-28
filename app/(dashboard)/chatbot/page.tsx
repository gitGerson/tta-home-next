import { Suspense } from "react";
import { ChatbotWorkspace } from "@/modules/chatbot/components/ChatbotWorkspace";

export const metadata = {
  title: "Chatbot Conversations | Tong Tji CRM",
  description: "Visual canvas conversation builder and chatbot runtime configuration",
};

export default function ChatbotPage() {
  return (
    <Suspense fallback={null}>
      <ChatbotWorkspace />
    </Suspense>
  );
}

