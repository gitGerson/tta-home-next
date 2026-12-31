import { Metadata } from "next";
import { Box, Flex, Heading, Text } from "@radix-ui/themes";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Application starter kit dashboard",
};

export default function HomePage() {
  return (
    <Box p={{ initial: "4", sm: "6" }} style={{ width: "100%", maxWidth: "100%" }}>
      <Flex direction="column" gap="2">
        <Heading as="h1" size={{ initial: "5", sm: "6" }} weight="medium">
          Welcome
        </Heading>
        <Text size="2" color="gray">
          Shell, authentication, RBAC, and user management are ready. Start adding your modules here.
        </Text>
      </Flex>
    </Box>
  );
}
