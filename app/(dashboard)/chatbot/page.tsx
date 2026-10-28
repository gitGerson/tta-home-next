import { Suspense } from "react";
import { ChatbotWorkspace } from "@/modules/chatbot/components/ChatbotWorkspace";

export const metadata = {
  title: "Chatbot & Visual Flow Builder | Tong Tji CRM",
  description: "Visual canvas flow builder and chatbot runtime configuration",
};

export default function ChatbotPage() {
  return (
    <Suspense fallback={null}>
      <ChatbotWorkspace />
    </Suspense>
  );
}

