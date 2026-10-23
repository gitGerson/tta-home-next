import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Sidebar } from "@/components/layout/Sidebar";
import { Box, Flex } from "@radix-ui/themes";

async function SessionGuard({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <Flex
      style={{
        minHeight: "100vh",
        width: "100%",
        backgroundColor: "var(--gray-1)",
      }}
    >
      <Sidebar />
      <Box
        style={{
          flex: 1,
          minWidth: 0,
          overflowY: "auto",
          backgroundColor: "var(--gray-1)",
        }}
      >
        {children}
      </Box>
    </Flex>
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

