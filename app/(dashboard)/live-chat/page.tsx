import { Suspense } from "react";
import { LiveChatWorkspace } from "@/modules/conversations/components/LiveChatWorkspace";

export default function LiveChatPage() {
  return (
    <Suspense fallback={null}>
      <LiveChatWorkspace />
    </Suspense>
  );
}
