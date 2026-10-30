"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Flex, Heading, Text, Tabs, Box, IconButton } from "@radix-ui/themes";
import { Settings as SettingsIcon, Users, Headphones, ShieldCheck, Webhook, MessageSquareText, FileText, ScrollText, Menu } from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { UsersTab } from "@/modules/users/components/UsersTab";
import { AgentsTab } from "@/modules/assignments/components/AgentsTab";
import { RolesTab } from "@/modules/rbac/components/RolesTab";
import { WebhookTab } from "@/modules/webhook/components/WebhookTab";
import { CannedResponsesTab } from "@/modules/canned-responses/components/CannedResponsesTab";
import { FormTemplatesTab } from "@/modules/forms/components/FormTemplatesTab";
import { TncBuilderTab } from "@/modules/conversations/components/TncBuilderTab";

const VALID_TABS = ["users", "agents", "roles", "webhook", "canned-responses", "forms", "tnc"] as const;
type SettingsTab = (typeof VALID_TABS)[number];
const STORAGE_KEY = "tta_settings_active_tab";

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const { openMobileSidebar } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const isValidParam = VALID_TABS.includes(tabParam as SettingsTab);

  // Derive active tab from URL param, with fallback to "users"
  const activeTab: SettingsTab = isValidParam ? (tabParam as SettingsTab) : "users";

  // If no tab in URL, restore from sessionStorage if available
  useEffect(() => {
    if (!tabParam) {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved && VALID_TABS.includes(saved as SettingsTab) && saved !== "users") {
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", saved);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      }
    } else if (isValidParam) {
      sessionStorage.setItem(STORAGE_KEY, tabParam);
    }
  }, [tabParam, isValidParam, pathname, router, searchParams]);

  const handleTabChange = (val: string) => {
    if (!VALID_TABS.includes(val as SettingsTab)) return;

    sessionStorage.setItem(STORAGE_KEY, val);

    const params = new URLSearchParams(searchParams.toString());
    if (val === "users") {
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
            <Tabs.Trigger value="users" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <Users size={15} />
                <span>Users</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="agents" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <Headphones size={15} />
                <span>Agents</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="roles" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <ShieldCheck size={15} />
                <span>Roles & Permissions</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="webhook" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <Webhook size={15} />
                <span>Webhook</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="canned-responses" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <MessageSquareText size={15} />
                <span>Template Responses</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="forms" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <FileText size={15} />
                <span>Form Templates</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="tnc" style={{ flexShrink: 0 }}>
              <Flex align="center" gap="2">
                <ScrollText size={15} />
                <span>T&amp;C Builder</span>
              </Flex>
            </Tabs.Trigger>
          </Tabs.List>

          <Box pt="4">
            <Tabs.Content value="users">
              <UsersTab />
            </Tabs.Content>
            <Tabs.Content value="agents">
              <AgentsTab />
            </Tabs.Content>
            <Tabs.Content value="roles">
              <RolesTab />
            </Tabs.Content>
            <Tabs.Content value="webhook">
              <WebhookTab />
            </Tabs.Content>
            <Tabs.Content value="canned-responses">
              <CannedResponsesTab />
            </Tabs.Content>
            <Tabs.Content value="forms">
              <FormTemplatesTab />
            </Tabs.Content>
            <Tabs.Content value="tnc">
              <TncBuilderTab />
            </Tabs.Content>
          </Box>
        </Tabs.Root>
      </Flex>
    </Box>
  );
}
