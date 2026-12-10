"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Box,
  Flex,
  Text,
  Button,
  Badge,
  Callout,
  TextField,
  TextArea,
  Switch,
  Code,
  Table,
  Tabs,
} from "@radix-ui/themes";
import {
  Activity,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  X,
  Save,
  RefreshCw,
  Webhook,
  MessageSquare,
  ShieldCheck,
  History,
  Link2,
} from "lucide-react";
import {
  getWebhookHistoryAction,
  updateWebhookSettingsAction,
  checkAndRegisterWebhookAction,
} from "../actions";
import type {
  WebhookEventDTO,
  WebhookReplyLogDTO,
  WebhookSettingsDTO,
  WhitelistedChannelItem,
} from "../types";

function formatDateTime(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

function getStatusColor(status: string): "jade" | "amber" | "red" | "gray" {
  switch (status) {
    case "accepted":
      return "jade";
    case "duplicate":
    case "sending":
      return "amber";
    case "failed":
      return "red";
    default:
      return "gray";
  }
}

export function WebhookTab() {
  const [settings, setSettings] = useState<WebhookSettingsDTO | null>(null);
  const [events, setEvents] = useState<WebhookEventDTO[]>([]);
  const [replies, setReplies] = useState<WebhookReplyLogDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form draft states
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [openingMessage, setOpeningMessage] = useState("");
  const [followUpTemplateId, setFollowUpTemplateId] = useState("");
  const [channels, setChannels] = useState<WhitelistedChannelItem[]>([]);
  const [newChannelId, setNewChannelId] = useState("");
  const [newChannelAlias, setNewChannelAlias] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Health check / registration state
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [healthResult, setHealthResult] = useState<{
    success: boolean;
    message: string;
    httpCode?: number;
  } | null>(null);

  // General feedback banner
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4500);
  };

  const loadWebhookData = useCallback(
    async (preserveDraft = false) => {
      try {
        const res = await getWebhookHistoryAction();
        if (res.success && res.data) {
          setSettings(res.data.settings);
          setEvents(res.data.events);
          setReplies(res.data.replies);

          if (!preserveDraft) {
            setAutoReplyEnabled(res.data.settings.autoReplyEnabled);
            setOpeningMessage(res.data.settings.openingMessageTemplate);
            setFollowUpTemplateId(res.data.settings.followUpTemplateId || "");
            const loadedChannels = res.data.settings.whitelistedChannels?.length
              ? res.data.settings.whitelistedChannels
              : (res.data.settings.whitelistedChannelIds || []).map((id) => ({ channelId: id, alias: id }));
            setChannels(loadedChannels);
            setIsDirty(false);
          }
        } else {
          showFeedback(res.message || "Failed to load webhook configuration.", "error");
        }
      } catch {
        showFeedback("Failed to load webhook configuration.", "error");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const res = await getWebhookHistoryAction();
        if (ignore) return;
        if (res.success && res.data) {
          setSettings(res.data.settings);
          setEvents(res.data.events);
          setReplies(res.data.replies);
          setAutoReplyEnabled(res.data.settings.autoReplyEnabled);
          setOpeningMessage(res.data.settings.openingMessageTemplate);
          setFollowUpTemplateId(res.data.settings.followUpTemplateId || "");
          const loadedChannels = res.data.settings.whitelistedChannels?.length
            ? res.data.settings.whitelistedChannels
            : (res.data.settings.whitelistedChannelIds || []).map((id) => ({ channelId: id, alias: id }));
          setChannels(loadedChannels);
          setIsDirty(false);
        } else {
          showFeedback(res.message || "Failed to load webhook configuration.", "error");
        }
      } catch {
        if (!ignore) {
          showFeedback("Failed to load webhook configuration.", "error");
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }
    void init();
    return () => {
      ignore = true;
    };
  }, []);

  const handleAddChannel = () => {
    const trimmedId = newChannelId.trim();
    const trimmedAlias = newChannelAlias.trim();
    if (!trimmedId || !trimmedAlias) return;

    if (channels.some((c) => c.channelId.toLowerCase() === trimmedId.toLowerCase())) {
      showFeedback("Channel ID already exists in the whitelist.", "error");
      return;
    }

    setChannels((prev) => [...prev, { channelId: trimmedId, alias: trimmedAlias }]);
    setNewChannelId("");
    setNewChannelAlias("");
    setIsDirty(true);
  };

  const handleRemoveChannel = (channelIdToRemove: string) => {
    setChannels((prev) => {
      const next = prev.filter((c) => c.channelId !== channelIdToRemove);
      if (next.length === 0) {
        setAutoReplyEnabled(false);
      }
      return next;
    });
    setIsDirty(true);
  };

  const channelAliasMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of channels) {
      map.set(c.channelId.toLowerCase(), c.alias);
    }
    return map;
  }, [channels]);

  const handleInsertLinkPlaceholder = () => {
    if (!openingMessage.includes("{link}")) {
      setOpeningMessage((prev) => `${prev.trimEnd()}\n{link}`);
      setIsDirty(true);
    }
  };

  const handleSaveSettings = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const res = await updateWebhookSettingsAction({
        autoReplyEnabled,
        openingMessageTemplate: openingMessage,
        followUpTemplateId: followUpTemplateId.trim(),
        whitelistedChannels: channels,
        whitelistedChannelIds: channels.map((c) => c.channelId),
      });

      if (res.success && res.data) {
        setSettings(res.data);
        setAutoReplyEnabled(res.data.autoReplyEnabled);
        setOpeningMessage(res.data.openingMessageTemplate);
        setFollowUpTemplateId(res.data.followUpTemplateId || "");
        const savedChannels = res.data.whitelistedChannels?.length
          ? res.data.whitelistedChannels
          : (res.data.whitelistedChannelIds || []).map((id) => ({ channelId: id, alias: id }));
        setChannels(savedChannels);
        setIsDirty(false);
        showFeedback(res.message || "Settings saved.", "success");
      } else {
        showFeedback(res.message || "Failed to save settings.", "error");
      }
    } catch {
      showFeedback("An unexpected error occurred while saving settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCheckAndRegister = async () => {
    if (isCheckingHealth) return;
    setIsCheckingHealth(true);
    setHealthResult(null);
    try {
      const res = await checkAndRegisterWebhookAction();
      setHealthResult({
        success: res.success,
        message:
          res.message ||
          (res.success
            ? "Webhook health verified and registered."
            : "Webhook check failed."),
        httpCode: res.data?.httpCode,
      });
      await loadWebhookData(true);
    } catch {
      setHealthResult({
        success: false,
        message: "Failed to communicate with server while checking webhook health.",
      });
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const handleRefreshHistory = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    await loadWebhookData(true);
  };

  if (isLoading) {
    return (
      <Flex align="center" justify="center" py="8" gap="2">
        <Loader2 size={18} className="animate-spin" style={{ color: "var(--jade-11)" }} />
        <Text size="2" color="gray">
          Loading webhook configuration & history...
        </Text>
      </Flex>
    );
  }

  const sampleLink = `${
    settings?.callbackUrl.replace("/api/webhooks/qontak", "") || "https://crm.tongtji.com"
  }/c/c7a91d4e2f`;

  const previewText = openingMessage.includes("{link}")
    ? openingMessage.replaceAll("{link}", sampleLink)
    : `${openingMessage}\n${sampleLink}`;

  return (
    <Flex direction="column" gap="6">
      {feedback && (
        <Callout.Root
          color={feedback.type === "success" ? "jade" : "red"}
          size="1"
          role="status"
        >
          <Callout.Icon>
            {feedback.type === "success" ? (
              <CheckCircle2 size={15} />
            ) : (
              <AlertCircle size={15} />
            )}
          </Callout.Icon>
          <Callout.Text>{feedback.text}</Callout.Text>
        </Callout.Root>
      )}

      {/* Section 1: Webhook Health & One-Click Registration */}
      <Box
        p="5"
        style={{
          border: "1px solid var(--gray-a4)",
          borderRadius: "var(--radius-3)",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Flex
          direction={{ initial: "column", md: "row" }}
          justify="between"
          align={{ initial: "stretch", md: "center" }}
          gap="5"
        >
          <Flex direction="column" gap="3" style={{ flex: 1 }}>
            <Flex align="center" gap="2" wrap="wrap">
              <Webhook size={18} style={{ color: "var(--jade-11)" }} />
              <Text size="3" weight="medium">
                Webhook Endpoint & Health Status
              </Text>
              <Badge
                color={settings?.accessTokenConfigured ? "jade" : "amber"}
                variant="soft"
                size="1"
              >
                {settings?.accessTokenConfigured ? "Access Token Ready" : "Access Token Missing"}
              </Badge>
              <Badge
                color={settings?.webhookTokenConfigured ? "jade" : "gray"}
                variant="soft"
                size="1"
              >
                {settings?.webhookTokenConfigured ? "Callback Secret Active" : "No Callback Secret"}
              </Badge>
              <Badge
                color={
                  (settings?.whitelistedChannelIds.length ?? 0) > 0 ? "jade" : "amber"
                }
                variant="soft"
                size="1"
              >
                {(settings?.whitelistedChannelIds.length ?? 0) > 0
                  ? `${settings?.whitelistedChannelIds.length} Channel(s) Active`
                  : "Failsafe: 0 Channels Whitelisted"}
              </Badge>
            </Flex>

            <Text size="2" color="gray">
              Automatically checks connectivity to Mekari Qontak and registers this CRM&apos;s
              webhook path (<Code variant="soft">/api/webhooks/qontak</Code>) for room creation
              events.
            </Text>

            <Flex align="center" gap="2" wrap="wrap" pt="1">
              <Text size="1" color="gray" weight="medium">
                Target URL:
              </Text>
              <Code size="2" variant="outline">
                {settings?.callbackUrl}
              </Code>
              {settings?.lastRegisteredAt && (
                <Text
                  size="1"
                  color="gray"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  • Last registered: {formatDateTime(settings.lastRegisteredAt)}
                </Text>
              )}
            </Flex>
          </Flex>

          <Flex direction="column" align={{ initial: "stretch", md: "end" }} gap="1">
            <Button
              size="2"
              variant="solid"
              disabled={
                isCheckingHealth ||
                !settings?.accessTokenConfigured ||
                (settings?.whitelistedChannelIds.length ?? 0) === 0
              }
              onClick={handleCheckAndRegister}
            >
              {isCheckingHealth ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Activity size={15} />
              )}
              <span>
                {isCheckingHealth
                  ? "Checking & Registering..."
                  : "Check Health & Register Webhook"}
              </span>
            </Button>
            {(settings?.whitelistedChannelIds.length ?? 0) === 0 && (
              <Text size="1" color="amber">
                Save at least 1 whitelisted channel below to enable webhook
              </Text>
            )}
          </Flex>
        </Flex>

        {healthResult && (
          <Box pt="4">
            <Callout.Root
              color={healthResult.success ? "jade" : "amber"}
              size="1"
            >
              <Callout.Icon>
                {healthResult.success ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <AlertCircle size={15} />
                )}
              </Callout.Icon>
              <Callout.Text>
                {healthResult.message}
                {healthResult.httpCode ? ` (HTTP ${healthResult.httpCode})` : ""}
              </Callout.Text>
            </Callout.Root>
          </Box>
        )}
      </Box>

      {/* Section 2: Channel Whitelist & Customer Message Configuration */}
      <Box
        p="5"
        style={{
          border: "1px solid var(--gray-a4)",
          borderRadius: "var(--radius-3)",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Flex direction="column" gap="5">
          {/* Card Header */}
          <Flex justify="between" align="center" wrap="wrap" gap="4">
            <Flex direction="column" gap="1">
              <Flex align="center" gap="2">
                <MessageSquare size={18} style={{ color: "var(--jade-11)" }} />
                <Text size="3" weight="medium">
                  Channel Whitelist & Customer Opening Message
                </Text>
              </Flex>
              <Text size="2" color="gray">
                Configure approved WhatsApp channel IDs and the automated opening reply containing
                the customer&apos;s personal web-chat link.
              </Text>
            </Flex>

            <Flex direction="column" align={{ initial: "start", sm: "end" }} gap="1">
              <Flex align="center" gap="3">
                <Text
                  as="label"
                  size="2"
                  weight="medium"
                  htmlFor="auto-reply-switch"
                  color={channels.length === 0 ? "gray" : undefined}
                >
                  Auto-Reply Enabled
                </Text>
                <Switch
                  id="auto-reply-switch"
                  disabled={channels.length === 0}
                  checked={channels.length > 0 && autoReplyEnabled}
                  onCheckedChange={(checked) => {
                    if (channels.length === 0) return;
                    setAutoReplyEnabled(checked);
                    setIsDirty(true);
                  }}
                />
              </Flex>
              {channels.length === 0 && (
                <Text size="1" color="gray">
                  Requires at least 1 whitelisted channel
                </Text>
              )}
            </Flex>
          </Flex>

          <Box my="1" style={{ borderTop: "1px solid var(--gray-a3)" }} />

          {/* Sub-section 2A: Whitelisted Channel IDs with Required Alias */}
          <Flex direction="column" gap="3">
            <Flex direction="column" gap="1">
              <Flex align="center" gap="2">
                <ShieldCheck size={16} style={{ color: "var(--jade-11)" }} />
                <Text as="label" size="2" weight="medium">
                  Whitelisted WhatsApp Channels & Aliases
                </Text>
                <Badge color={channels.length > 0 ? "jade" : "amber"} variant="soft" size="1">
                  {channels.length} configured
                </Badge>
              </Flex>
              <Text size="2" color="gray">
                Only incoming Qontak <Code>room_created</Code> events matching one of these{" "}
                <Code>channel_integration_id</Code> values will be accepted. Each channel requires an alias name for clear identification.
              </Text>
            </Flex>

            {/* Inputs: Channel ID + Alias Name + Add Button */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 max-w-2xl">
              <div className="sm:col-span-6">
                <Text as="label" htmlFor="new-channel-id" size="1" weight="medium" className="text-neutral-600 mb-1 block">
                  Channel Integration ID <span className="text-red-500">*</span>
                </Text>
                <TextField.Root
                  id="new-channel-id"
                  size="2"
                  placeholder="e.g. 5d84a7e2-040d-48b4-9ce5-..."
                  value={newChannelId}
                  onChange={(e) => setNewChannelId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddChannel();
                    }
                  }}
                />
              </div>

              <div className="sm:col-span-4">
                <Text as="label" htmlFor="new-channel-alias" size="1" weight="medium" className="text-neutral-600 mb-1 block">
                  Alias Name <span className="text-red-500">*</span>
                </Text>
                <TextField.Root
                  id="new-channel-alias"
                  size="2"
                  placeholder="e.g. CS Utama, Tea Bar..."
                  value={newChannelAlias}
                  onChange={(e) => setNewChannelAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddChannel();
                    }
                  }}
                />
              </div>

              <div className="sm:col-span-2 flex items-end">
                <Button
                  type="button"
                  size="2"
                  variant="soft"
                  onClick={handleAddChannel}
                  disabled={!newChannelId.trim() || !newChannelAlias.trim()}
                  className="w-full cursor-pointer font-medium"
                >
                  <Plus size={15} />
                  <span>Add</span>
                </Button>
              </div>
            </div>

            {/* Configured Channels Grid */}
            {channels.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
                {channels.map((ch) => (
                  <div
                    key={ch.channelId}
                    className="flex items-center justify-between p-2.5 bg-neutral-50/80 border border-neutral-200/90 rounded-lg hover:border-emerald-300 transition-colors shadow-2xs"
                  >
                    <div className="min-w-0 pr-2 space-y-0.5">
                      <div className="text-xs font-bold text-neutral-900 truncate">
                        {ch.alias}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 truncate" title={ch.channelId}>
                        {ch.channelId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveChannel(ch.channelId)}
                      aria-label={`Remove channel ${ch.alias}`}
                      title={`Remove channel ${ch.alias}`}
                      className="cursor-pointer p-1 rounded-md text-neutral-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Box pt="1">
                <Callout.Root color="amber" size="1">
                  <Callout.Icon>
                    <AlertCircle size={15} />
                  </Callout.Icon>
                  <Callout.Text>
                    <strong>Failsafe Active:</strong> No channels are whitelisted. The webhook
                    will not process any incoming events or send replies until at least one WhatsApp{" "}
                    channel integration ID and alias are added and saved.
                  </Callout.Text>
                </Callout.Root>
              </Box>
            )}
          </Flex>

          <Box my="1" style={{ borderTop: "1px solid var(--gray-a3)" }} />

          {/* Sub-section 2B: Opening Message Template & Live Preview */}
          <Flex direction={{ initial: "column", md: "row" }} gap="6">
            <Flex direction="column" gap="3" style={{ flex: 1 }}>
              <Flex justify="between" align="center" style={{ minHeight: "28px" }}>
                <Text as="label" htmlFor="opening-message-textarea" size="2" weight="medium">
                  Opening WhatsApp Message Template
                </Text>
                <Button
                  type="button"
                  size="1"
                  variant="ghost"
                  onClick={handleInsertLinkPlaceholder}
                >
                  <Link2 size={13} />
                  <span>Insert {"{link}"}</span>
                </Button>
              </Flex>
              <TextArea
                id="opening-message-textarea"
                rows={4}
                style={{ minHeight: "108px" }}
                value={openingMessage}
                onChange={(e) => {
                  setOpeningMessage(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Halo! Silakan klik tautan berikut untuk memulai percakapan: {link}"
              />
              <Text size="1" color="gray">
                Use <Code>{"{link}"}</Code> to place the customer&apos;s unique web-chat session URL.
                If omitted, the link is appended on a new line automatically.
              </Text>

              <Box pt="2">
                <Text as="label" htmlFor="follow-up-template-id" size="2" weight="medium">
                  Follow-Up WhatsApp Template ID (Outbound Direct)
                </Text>
                <TextField.Root
                  id="follow-up-template-id"
                  mt="1"
                  value={followUpTemplateId}
                  onChange={(e) => {
                    setFollowUpTemplateId(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g. 60cccaa0-ccd9-4efd-bdfb-875859c4b50a"
                />
                <Text size="1" color="gray" mt="1" style={{ display: "block" }}>
                  Approved Mekari Qontak template ID used by Live Chat&apos;s{" "}
                  <strong>Follow Up</strong> button to resend the customer&apos;s link via{" "}
                  <Code>{"{{1}}"}</Code> (full URL) outside the 24-hour window.
                </Text>
              </Box>
            </Flex>

            <Flex direction="column" gap="3" style={{ flex: 1 }}>
              <Flex align="center" style={{ minHeight: "28px" }}>
                <Text size="2" weight="medium" color="gray">
                  Customer WhatsApp Preview
                </Text>
              </Flex>
              <Box
                p="3"
                style={{
                  border: "1px solid var(--gray-a4)",
                  borderRadius: "var(--radius-2)",
                  backgroundColor: "var(--gray-a2)",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  minHeight: "108px",
                }}
              >
                <Text size="2">{previewText}</Text>
              </Box>
            </Flex>
          </Flex>

          <Box my="1" style={{ borderTop: "1px solid var(--gray-a3)" }} />

          {/* Card Footer */}
          <Flex justify="end" align="center" gap="3">
            {isDirty && (
              <Text size="2" color="amber">
                You have unsaved changes
              </Text>
            )}
            <Button
              size="2"
              onClick={handleSaveSettings}
              disabled={!isDirty || isSaving || !openingMessage.trim()}
            >
              {isSaving ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Save size={15} />
              )}
              <span>{isSaving ? "Saving..." : "Save Webhook Settings"}</span>
            </Button>
          </Flex>
        </Flex>
      </Box>

      {/* Section 3: Webhook & Reply History */}
      <Box
        p="5"
        style={{
          border: "1px solid var(--gray-a4)",
          borderRadius: "var(--radius-3)",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Flex direction="column" gap="4">
          <Flex justify="between" align="center" wrap="wrap" gap="3">
            <Flex align="center" gap="2">
              <History size={18} style={{ color: "var(--jade-11)" }} />
              <Text size="3" weight="medium">
                Webhook Events & Reply History
              </Text>
            </Flex>

            <Button
              variant="soft"
              color="gray"
              size="1"
              onClick={handleRefreshHistory}
              disabled={isRefreshing}
            >
              <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} />
              <span>Refresh</span>
            </Button>
          </Flex>

          <Tabs.Root defaultValue="events">
            <Tabs.List size="2" style={{ borderBottom: "1px solid var(--gray-a3)" }}>
              <Tabs.Trigger value="events">
                Incoming Events ({events.length})
              </Tabs.Trigger>
              <Tabs.Trigger value="replies">
                Outbound Replies ({replies.length})
              </Tabs.Trigger>
            </Tabs.List>

            <Box pt="4">
              <Tabs.Content value="events">
                {events.length === 0 ? (
                  <Box py="6" style={{ textAlign: "center" }}>
                    <Text size="2" color="gray">
                      No webhook events received yet.
                    </Text>
                  </Box>
                ) : (
                  <Table.Root size="1" variant="surface">
                    <Table.Header>
                      <Table.Row>
                        <Table.ColumnHeaderCell>Time</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Event</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Room / Customer</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Channel ID</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Detail</Table.ColumnHeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {events.map((ev) => (
                        <Table.Row key={ev.id}>
                          <Table.Cell
                            style={{
                              whiteSpace: "nowrap",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            <Text size="1" color="gray">
                              {formatDateTime(ev.createdAt)}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Code size="1">{ev.event}</Code>
                          </Table.Cell>
                          <Table.Cell>
                            <Badge color={getStatusColor(ev.status)} variant="soft" size="1">
                              {ev.status}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell>
                            <Flex direction="column">
                              <Text size="1" weight="medium">
                                {ev.senderName && ev.senderName.toLowerCase() !== "qontak test"
                                  ? ev.senderName
                                  : ev.senderNumber || "-"}
                              </Text>
                              <Text size="1" color="gray">
                                Room: {ev.roomId}
                              </Text>
                            </Flex>
                          </Table.Cell>
                          <Table.Cell>
                            <Flex direction="column">
                              {channelAliasMap.get(ev.channelId.toLowerCase()) && (
                                <Text size="1" weight="bold" className="text-neutral-900 truncate">
                                  {channelAliasMap.get(ev.channelId.toLowerCase())}
                                </Text>
                              )}
                              <Code size="1" variant="ghost" className="text-neutral-500 truncate max-w-[140px]">
                                {ev.channelId}
                              </Code>
                            </Flex>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="1" color="gray">
                              {ev.detail || "-"}
                            </Text>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                )}
              </Tabs.Content>

              <Tabs.Content value="replies">
                {replies.length === 0 ? (
                  <Box py="6" style={{ textAlign: "center" }}>
                    <Text size="2" color="gray">
                      No automated WhatsApp reply attempts recorded yet.
                    </Text>
                  </Box>
                ) : (
                  <Table.Root size="1" variant="surface">
                    <Table.Header>
                      <Table.Row>
                        <Table.ColumnHeaderCell>Time</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Status</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>HTTP</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Room / Recipient</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Message Sent</Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell>Detail</Table.ColumnHeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {replies.map((rep) => (
                        <Table.Row key={rep.id}>
                          <Table.Cell
                            style={{
                              whiteSpace: "nowrap",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            <Text size="1" color="gray">
                              {formatDateTime(rep.createdAt)}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Badge color={getStatusColor(rep.status)} variant="soft" size="1">
                              {rep.status}
                            </Badge>
                          </Table.Cell>
                          <Table.Cell style={{ fontVariantNumeric: "tabular-nums" }}>
                            <Text size="1">{rep.httpCode ?? "-"}</Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Flex direction="column">
                              <Text size="1" weight="medium">
                                {rep.recipientPhone || "-"}
                              </Text>
                              <Text size="1" color="gray">
                                Room: {rep.roomId}
                              </Text>
                            </Flex>
                          </Table.Cell>
                          <Table.Cell style={{ maxWidth: "280px" }}>
                            <Text
                              size="1"
                              style={{
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                              }}
                            >
                              {rep.text}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="1" color="gray">
                              {rep.detail || "-"}
                            </Text>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                )}
              </Tabs.Content>
            </Box>
          </Tabs.Root>
        </Flex>
      </Box>
    </Flex>
  );
}
