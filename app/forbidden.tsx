"use client";

import { useRouter } from "next/navigation";
import { Box, Button, Flex, Heading, Text } from "@radix-ui/themes";
import { ArrowLeft, ShieldAlert } from "lucide-react";

export default function ForbiddenPage() {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  };

  return (
    <Flex
      align="center"
      justify="center"
      p="6"
      style={{ minHeight: "100%", width: "100%" }}
    >
      <Box
        p="6"
        style={{
          maxWidth: "420px",
          width: "100%",
          textAlign: "center",
          backgroundColor: "var(--color-surface)",
          border: "1px solid var(--gray-a4)",
          borderRadius: "var(--radius-4)",
        }}
      >
        <Flex direction="column" align="center" gap="4">
          <Flex
            align="center"
            justify="center"
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "9999px",
              backgroundColor: "var(--red-a3)",
              color: "var(--red-11)",
            }}
          >
            <ShieldAlert size={24} />
          </Flex>

          <Flex direction="column" gap="1">
            <Text size="1" weight="bold" color="red" style={{ letterSpacing: "0.08em" }}>
              403 FORBIDDEN
            </Text>
            <Heading as="h1" size="5" weight="medium">
              Access Denied
            </Heading>
            <Text size="2" color="gray">
              You do not have permission to view this page. Contact an administrator if you need access.
            </Text>
          </Flex>

          <Button
            size="2"
            variant="soft"
            color="gray"
            onClick={handleBack}
            style={{ cursor: "pointer" }}
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </Button>
        </Flex>
      </Box>
    </Flex>
  );
}
