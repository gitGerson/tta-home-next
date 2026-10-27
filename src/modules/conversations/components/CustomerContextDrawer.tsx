"use client";

import { useState } from "react";
import {
  Box,
  Flex,
  Text,
  Badge,
  Button,
  IconButton,
  ScrollArea,
  Avatar,
  Separator,
  Tabs,
} from "@radix-ui/themes";
import {
  X,
  User,
  Phone,
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ExternalLink,
  ArrowRightLeft,
  Copy,
  Check,
  FileText,
  Layers,
  Building2,
  UserCheck,
} from "lucide-react";
import type { ConversationSessionDTO, SessionStatusType } from "../types";
import { getCustomerDisplayName, formatPhoneNumber } from "../utils/format";

interface CustomerContextDrawerProps {
  session: ConversationSessionDTO | null;
  onClose: () => void;
  onTransferClick: () => void;
  onResolveClick: () => void;
}

function getStatusBadgeColor(
  status: SessionStatusType
): "amber" | "jade" | "gray" | "blue" {
  switch (status) {
    case "QUEUED":
      return "amber";
    case "ACTIVE":
      return "jade";
    case "BOT":
      return "blue";
    default:
      return "gray";
  }
}

export function CustomerContextDrawer({
  session,
  onClose,
  onTransferClick,
  onResolveClick,
}: CustomerContextDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"summary" | "tickets">("summary");

  if (!session) return null;

  const { customer } = session;
  const displayName = getCustomerDisplayName(customer);
  const rawPhone = customer.phoneNumber || customer.accountUniqId;
  const formattedPhone = formatPhoneNumber(rawPhone);
  const isResolvedOrClosed =
    session.status === "RESOLVED" || session.status === "CLOSED";

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <Flex
      direction="column"
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "var(--color-surface)",
        borderLeft: "1px solid var(--gray-a4)",
      }}
    >
      {/* Top Header */}
      <Box
        px="4"
        py="3"
        style={{
          borderBottom: "1px solid var(--gray-a4)",
        }}
      >
        <Flex justify="between" align="center">
          <Flex align="center" gap="2">
            <User size={16} style={{ color: "var(--jade-11)" }} />
            <Text size="3" weight="bold">
              Konteks Pelanggan
            </Text>
          </Flex>
          <IconButton
            variant="ghost"
            color="gray"
            size="2"
            onClick={onClose}
            aria-label="Tutup panel informasi"
          >
            <X size={16} />
          </IconButton>
        </Flex>
      </Box>

      {/* Tabs */}
      <Tabs.Root
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as "summary" | "tickets")}
      >
        <Box px="4" pt="2" style={{ borderBottom: "1px solid var(--gray-a3)" }}>
          <Tabs.List size="1">
            <Tabs.Trigger value="summary">
              <Flex align="center" gap="1">
                <Layers size={13} />
                <span>Ringkasan</span>
              </Flex>
            </Tabs.Trigger>
            <Tabs.Trigger value="tickets">
              <Flex align="center" gap="1">
                <FileText size={13} />
                <span>Tiket Keluhan</span>
              </Flex>
            </Tabs.Trigger>
          </Tabs.List>
        </Box>

        <ScrollArea type="auto" scrollbars="vertical" style={{ flex: 1 }}>
          <Tabs.Content value="summary">
            <Box p="4">
              <Flex direction="column" gap="4">
                {/* Customer Profile Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Flex align="center" gap="3" mb="3">
                    <Avatar
                      fallback={getInitials(displayName)}
                      size="3"
                      radius="full"
                      color="jade"
                      variant="soft"
                    />
                    <Flex direction="column" style={{ minWidth: 0, flex: 1 }}>
                      <Text size="2" weight="bold" truncate>
                        {displayName}
                      </Text>
                      <Flex align="center" gap="1">
                        <Phone size={11} style={{ color: "var(--gray-9)" }} />
                        <Text
                          size="1"
                          color="gray"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {formattedPhone}
                        </Text>
                      </Flex>
                    </Flex>
                  </Flex>

                  <Separator size="4" mb="3" />

                  <Flex direction="column" gap="2">
                    {/* Phone / WA ID */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        No. WhatsApp
                      </Text>
                      <Flex align="center" gap="1">
                        <Text
                          size="1"
                          weight="medium"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {rawPhone}
                        </Text>
                        <IconButton
                          size="1"
                          variant="ghost"
                          color="gray"
                          onClick={() => handleCopy(rawPhone, "phone")}
                          title="Salin nomor"
                        >
                          {copiedKey === "phone" ? (
                            <Check size={12} style={{ color: "var(--jade-11)" }} />
                          ) : (
                            <Copy size={12} />
                          )}
                        </IconButton>
                      </Flex>
                    </Flex>

                    {/* Qontak Room ID if available */}
                    {session.qontakRoomId && (
                      <Flex justify="between" align="center">
                        <Text size="1" color="gray">
                          Qontak Room
                        </Text>
                        <Flex align="center" gap="1">
                          <Text
                            size="1"
                            color="gray"
                            style={{
                              fontFamily: "monospace",
                              fontSize: "11px",
                              maxWidth: "110px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {session.qontakRoomId}
                          </Text>
                          <IconButton
                            size="1"
                            variant="ghost"
                            color="gray"
                            onClick={() => handleCopy(session.qontakRoomId!, "qontak")}
                            title="Salin Qontak Room ID"
                          >
                            {copiedKey === "qontak" ? (
                              <Check size={12} style={{ color: "var(--jade-11)" }} />
                            ) : (
                              <Copy size={12} />
                            )}
                          </IconButton>
                        </Flex>
                      </Flex>
                    )}

                    {/* Consent status */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Persetujuan S&K
                      </Text>
                      {customer.hasAcceptedConsent ? (
                        <Badge size="1" color="jade" variant="soft">
                          <Flex align="center" gap="1">
                            <ShieldCheck size={11} />
                            <span>Disetujui</span>
                          </Flex>
                        </Badge>
                      ) : (
                        <Badge size="1" color="amber" variant="soft">
                          Belum Setuju
                        </Badge>
                      )}
                    </Flex>

                    {/* Registered Date */}
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Kontak Pertama
                      </Text>
                      <Flex align="center" gap="1">
                        <Calendar size={11} style={{ color: "var(--gray-9)" }} />
                        <Text size="1" color="gray">
                          {new Date(customer.createdAt).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </Text>
                      </Flex>
                    </Flex>
                  </Flex>
                </Box>

                {/* Session Details Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Text size="2" weight="bold" mb="3">
                    Status Sesi Percakapan
                  </Text>

                  <Flex direction="column" gap="2">
                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Status Saat Ini
                      </Text>
                      <Badge
                        size="1"
                        variant="soft"
                        color={getStatusBadgeColor(session.status)}
                      >
                        {session.status}
                      </Badge>
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Kategori Layanan
                      </Text>
                      <Badge size="1" variant="surface" color="gray">
                        {session.serviceCategory || "Belum Dipilih"}
                      </Badge>
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Agen Penanggung Jawab
                      </Text>
                      {session.assignedAgent ? (
                        <Flex align="center" gap="1">
                          <UserCheck size={12} style={{ color: "var(--jade-11)" }} />
                          <Text size="1" weight="medium">
                            {session.assignedAgent.name}
                          </Text>
                        </Flex>
                      ) : (
                        <Text size="1" color="amber">
                          Belum dialokasikan
                        </Text>
                      )}
                    </Flex>

                    <Flex justify="between" align="center">
                      <Text size="1" color="gray">
                        Mulai Sesi
                      </Text>
                      <Flex align="center" gap="1">
                        <Clock size={11} style={{ color: "var(--gray-9)" }} />
                        <Text size="1" color="gray">
                          {new Date(session.createdAt).toLocaleTimeString("id-ID", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Text>
                      </Flex>
                    </Flex>

                    {session.resolvedAt && (
                      <Flex justify="between" align="center">
                        <Text size="1" color="gray">
                          Diselesaikan Pada
                        </Text>
                        <Text size="1" color="jade">
                          {new Date(session.resolvedAt).toLocaleTimeString("id-ID", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </Text>
                      </Flex>
                    )}
                  </Flex>

                  {/* Customer Web Chat Link */}
                  {session.sessionToken && (
                    <Box mt="3" pt="2" style={{ borderTop: "1px solid var(--gray-a3)" }}>
                      <Button
                        size="1"
                        variant="outline"
                        color="gray"
                        style={{ width: "100%", cursor: "pointer" }}
                        onClick={() => window.open(`/c/${session.sessionToken}`, "_blank")}
                      >
                        <ExternalLink size={12} />
                        <span>Buka Chat Sisi Pelanggan</span>
                      </Button>
                    </Box>
                  )}
                </Box>

                {/* Quick Actions Card */}
                <Box
                  p="3"
                  style={{
                    backgroundColor: "var(--gray-2)",
                    borderRadius: "8px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Text size="2" weight="bold" mb="2">
                    Aksi Manajemen Percakapan
                  </Text>

                  <Flex direction="column" gap="2">
                    {!isResolvedOrClosed && (
                      <>
                        <Button
                          size="2"
                          variant="soft"
                          color="blue"
                          onClick={onTransferClick}
                          style={{ cursor: "pointer" }}
                        >
                          <ArrowRightLeft size={14} />
                          <span>Alihkan Percakapan</span>
                        </Button>

                        <Button
                          size="2"
                          variant="soft"
                          color="jade"
                          onClick={onResolveClick}
                          style={{ cursor: "pointer" }}
                        >
                          <CheckCircle2 size={14} />
                          <span>Selesaikan Percakapan</span>
                        </Button>
                      </>
                    )}

                    {isResolvedOrClosed && (
                      <Flex align="center" gap="2" p="2" style={{ backgroundColor: "var(--gray-3)", borderRadius: "6px" }}>
                        <CheckCircle2 size={16} style={{ color: "var(--jade-11)" }} />
                        <Text size="1" color="gray">
                          Percakapan ini telah selesai pada {session.resolvedAt ? new Date(session.resolvedAt).toLocaleTimeString("id-ID") : "hari ini"}.
                        </Text>
                      </Flex>
                    )}
                  </Flex>
                </Box>
              </Flex>
            </Box>
          </Tabs.Content>

          <Tabs.Content value="tickets">
            <Box p="4">
              <Flex
                direction="column"
                align="center"
                justify="center"
                py="6"
                gap="3"
                style={{
                  backgroundColor: "var(--gray-2)",
                  borderRadius: "8px",
                  border: "1px dashed var(--gray-a4)",
                  textAlign: "center",
                }}
              >
                <Box
                  p="3"
                  style={{
                    borderRadius: "9999px",
                    backgroundColor: "var(--jade-a2)",
                  }}
                >
                  <Building2 size={24} style={{ color: "var(--jade-11)" }} />
                </Box>
                <Text size="2" weight="medium">
                  Belum Ada Tiket Keluhan
                </Text>
                <Text size="1" color="gray" style={{ maxWidth: "240px", lineHeight: "1.4" }}>
                  Tiket keluhan dan respon form dinamis yang diisi pelanggan akan otomatis muncul di sini (MVP-03).
                </Text>
              </Flex>
            </Box>
          </Tabs.Content>
        </ScrollArea>
      </Tabs.Root>
    </Flex>
  );
}

