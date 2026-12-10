"use client";

import { useEffect } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Flex, Heading, Text, Tabs, Box, IconButton } from "@radix-ui/themes";
import {
  Settings as SettingsIcon,
  Users,
  Headphones,
  ShieldCheck,
  Webhook,
  MessageSquareText,
  FileText,
  ScrollText,
  Menu,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { UsersTab } from "@/modules/users/components/UsersTab";
import { AgentsTab } from "@/modules/assignments/components/AgentsTab";
import { RolesTab } from "@/modules/rbac/components/RolesTab";
import { WebhookTab } from "@/modules/webhook/components/WebhookTab";
import { CannedResponsesTab } from "@/modules/canned-responses/components/CannedResponsesTab";
import { FormTemplatesTab } from "@/modules/forms/components/FormTemplatesTab";
import { TncBuilderTab } from "@/modules/conversations/components/TncBuilderTab";
import type { SettingsTab } from "@/modules/rbac/navigation";

const STORAGE_KEY = "tta_settings_active_tab";

const TAB_META: Record<
  SettingsTab,
  { label: string; icon: typeof Users; render: () => React.ReactNode }
> = {
  users: { label: "Users", icon: Users, render: () => <UsersTab /> },
  agents: { label: "Agents", icon: Headphones, render: () => <AgentsTab /> },
  roles: { label: "Roles & Permissions", icon: ShieldCheck, render: () => <RolesTab /> },
  webhook: { label: "Webhook", icon: Webhook, render: () => <WebhookTab /> },
  "canned-responses": {
    label: "Template Responses",
    icon: MessageSquareText,
    render: () => <CannedResponsesTab />,
  },
  forms: { label: "Form Templates", icon: FileText, render: () => <FormTemplatesTab /> },
  tnc: { label: "T&C Builder", icon: ScrollText, render: () => <TncBuilderTab /> },
};

export function SettingsClient({ allowedTabs }: { allowedTabs: SettingsTab[] }) {
  const { openMobileSidebar } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const defaultTab = allowedTabs[0];
  const tabParam = searchParams.get("tab");
  const isAllowedParam = Boolean(tabParam && allowedTabs.includes(tabParam as SettingsTab));

  const activeTab: SettingsTab = isAllowedParam ? (tabParam as SettingsTab) : defaultTab;

  useEffect(() => {
    if (!tabParam) {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved && allowedTabs.includes(saved as SettingsTab) && saved !== defaultTab) {
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", saved);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    } else if (isAllowedParam) {
      sessionStorage.setItem(STORAGE_KEY, tabParam);
    }
  }, [tabParam, isAllowedParam, allowedTabs, defaultTab, pathname, router, searchParams]);

  const handleTabChange = (val: string) => {
    if (!allowedTabs.includes(val as SettingsTab)) return;

    sessionStorage.setItem(STORAGE_KEY, val);

    const params = new URLSearchParams(searchParams.toString());
    if (val === defaultTab) {
      params.delete("tab");
    } else {
      params.set("tab", val);
    }

    const qs = params.toString();
    const targetUrl = qs ? `${pathname}?${qs}` : pathname;
    router.replace(targetUrl, { scroll: false });
  };

  return (
    <Box p={{ initial: "4", sm: "6" }} style={{ width: "100%", maxWidth: "100%" }}>
      <Flex direction="column" gap="5">
        {/* Page Header */}
        <Flex direction="column" gap="1">
          <Flex align="center" gap="2" style={{ minWidth: 0 }}>
            <Flex
              align="center"
              justify="center"
              display={{ initial: "flex", md: "none" }}
              style={{ flexShrink: 0 }}
            >
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={openMobileSidebar}
                aria-label="Open Navigation Menu"
                style={{
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "28px",
                  height: "28px",
                  marginLeft: "-4px",
                }}
              >
                <Menu size={18} />
              </IconButton>
            </Flex>

            <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
              <SettingsIcon size={20} style={{ color: "var(--jade-11)", flexShrink: 0 }} />
              <Heading as="h1" size={{ initial: "4", sm: "5" }} weight="medium" style={{ lineHeight: 1 }}>
                Settings & Administration
              </Heading>
            </Flex>
          </Flex>
          <Text size="2" color="gray">
            Manage system user accounts, access roles, permissions, and webhook integrations.
          </Text>
        </Flex>

        {/* Tabbed Menu */}
        <Tabs.Root value={activeTab} onValueChange={handleTabChange}>
          <Tabs.List
            size="2"
            style={{
              borderBottom: "1px solid var(--gray-a3)",
              overflowX: "auto",
              maxWidth: "100%",
              whiteSpace: "nowrap",
            }}
            className="scrollbar-none"
          >
            {allowedTabs.map((tab) => {
              const meta = TAB_META[tab];
              const Icon = meta.icon;
              return (
                <Tabs.Trigger key={tab} value={tab} style={{ flexShrink: 0 }}>
                  <Flex align="center" gap="2">
                    <Icon size={15} />
                    <span>{meta.label}</span>
                  </Flex>
                </Tabs.Trigger>
              );
            })}
          </Tabs.List>

          <Box pt="4">
            {allowedTabs.map((tab) => (
              <Tabs.Content key={tab} value={tab}>
                {TAB_META[tab].render()}
              </Tabs.Content>
            ))}
          </Box>
        </Tabs.Root>
      </Flex>
    </Box>
  );
}
