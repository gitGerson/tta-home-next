import { Suspense } from "react";
import { Flex, Heading, Text, Tabs, Box } from "@radix-ui/themes";
import { Settings as SettingsIcon, Users, ShieldCheck } from "lucide-react";
import { UsersTab } from "@/modules/users/components/UsersTab";
import { RolesTab } from "@/modules/rbac/components/RolesTab";

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  return (
    <Box p={{ initial: "4", sm: "6" }} style={{ width: "100%", maxWidth: "100%" }}>
      <Flex direction="column" gap="5">
        {/* Page Header */}
        <Flex direction="column" gap="1">
          <Flex align="center" gap="2">
            <SettingsIcon size={22} style={{ color: "var(--jade-11)" }} />
            <Heading as="h1" size="5" weight="medium">
              Settings & Administration
            </Heading>
          </Flex>
          <Text size="2" color="gray">
            Manage system user accounts, access roles, and CRM domain permissions.
          </Text>
        </Flex>

        {/* Tabbed Menu */}
        <Tabs.Root defaultValue="users">
          <Tabs.List size="2" style={{ borderBottom: "1px solid var(--gray-a3)" }}>
            <Tabs.Trigger value="users">
              <Flex align="center" gap="2">
                <Users size={15} />
                <span>Users</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="roles">
              <Flex align="center" gap="2">
                <ShieldCheck size={15} />
                <span>Roles & Permissions</span>
              </Flex>
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="4">
            <Tabs.Content value="users">
              <UsersTab />
            </Tabs.Content>
            <Tabs.Content value="roles">
              <RolesTab />
            </Tabs.Content>
          </Box>
        </Tabs.Root>
      </Flex>
    </Box>
  );
}

