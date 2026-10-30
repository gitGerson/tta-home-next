import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarProvider } from "@/components/layout/SidebarContext";
import { Box, Flex } from "@radix-ui/themes";

async function SessionGuard({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  return (
    <SidebarProvider>
      <Flex
        style={{
          height: "100dvh",
          maxHeight: "100dvh",
          width: "100%",
          overflow: "hidden",
          backgroundColor: "var(--gray-1)",
        }}
      >
        <Sidebar userId={session.userId} />
        <Box
          style={{
            flex: 1,
            minWidth: 0,
            height: "100dvh",
            overflowY: "auto",
            backgroundColor: "var(--gray-1)",
          }}
        >
          {children}
        </Box>
      </Flex>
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

