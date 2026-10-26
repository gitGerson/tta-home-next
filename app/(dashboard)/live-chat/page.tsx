import { Suspense } from "react";
import { Flex, Heading, Text, Box } from "@radix-ui/themes";
import { MessageSquare } from "lucide-react";

export default function LiveChatPage() {
  return (
    <Suspense fallback={null}>
      <LiveChatContent />
    </Suspense>
  );
}

function LiveChatContent() {
  return (
    <Box p={{ initial: "4", sm: "6" }} style={{ width: "100%", maxWidth: "100%" }}>
      <Flex direction="column" gap="5">
        {/* Header */}
        <Flex direction="column" gap="1">
          <Flex align="center" gap="2">
            <MessageSquare size={22} style={{ color: "var(--jade-11)" }} />
            <Heading as="h1" size="5" weight="medium">
              Live Chat
            </Heading>
          </Flex>
          <Text size="2" color="gray">
            Customer Care agent workspace for live conversations, handovers, and resolution.
          </Text>
        </Flex>

        {/* Blank Workspace Placeholder */}
        <Box
          p="6"
          style={{
            border: "1px dashed var(--gray-a4)",
            borderRadius: "8px",
            backgroundColor: "var(--color-surface)",
            textAlign: "center",
          }}
        >
          <MessageSquare
            size={36}
            style={{ margin: "0 auto 8px auto", color: "var(--gray-8)" }}
          />
          <Text size="3" weight="medium" color="gray">
            Live Chat Workspace
          </Text>
          <Text size="1" color="gray" mt="1">
            Ready for 3-column chat layout (conversation queue, active chat stream, and customer context drawer).
          </Text>
        </Box>
      </Flex>
    </Box>
  );
}
