"use client";

import { useState, useEffect } from "react";
import {
  Flex,
  Box,
  Text,
  TextArea,
  Select,
  Button,
  RadioGroup,
  Callout,
  Badge,
} from "@radix-ui/themes";
import { AlertCircle, ArrowRightLeft, Loader2, UserCheck, Users } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { transferConversationAction, listAgentsForTransferAction } from "../actions";
import type { ConversationSessionDTO } from "../types";

interface TransferChatModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ConversationSessionDTO | null;
  onTransferSuccess: (updated: ConversationSessionDTO) => void;
}

interface AgentOption {
  id: number;
  name: string;
  username: string;
  email: string;
}

export function TransferChatModal({
  open,
  onOpenChange,
  session,
  onTransferSuccess,
}: TransferChatModalProps) {
  const [transferType, setTransferType] = useState<"AGENT" | "QUEUE">("AGENT");
  const [serviceCategory, setServiceCategory] = useState<"PRODUK" | "KULINER">("PRODUK");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [reason, setReason] = useState("");
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isLoadingAgents = open && agents.length === 0;

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevSession, setPrevSession] = useState(session);

  if (open !== prevOpen || session !== prevSession) {
    setPrevOpen(open);
    setPrevSession(session);
    if (open) {
      setErrorMessage(null);
      setReason("");
      setTransferType("AGENT");
      if (session?.serviceCategory === "KULINER") {
        setServiceCategory("KULINER");
      } else {
        setServiceCategory("PRODUK");
      }
    }
  }

  useEffect(() => {
    if (!open) return;
    let ignore = false;

    listAgentsForTransferAction().then((res) => {
      if (!ignore && res.success && res.data) {
        setAgents(res.data);
        const otherAgents = res.data.filter((a) => a.id !== session?.assignedAgentId);
        if (otherAgents.length > 0) {
          setSelectedAgentId(String(otherAgents[0].id));
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, [open, session?.assignedAgentId]);

  if (!session) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!reason.trim() || reason.trim().length < 3) {
      setErrorMessage("Catatan alasan transfer wajib diisi minimal 3 karakter.");
      return;
    }

    const targetAgent = transferType === "AGENT" && selectedAgentId ? parseInt(selectedAgentId, 10) : null;

    if (transferType === "AGENT" && !targetAgent) {
      setErrorMessage("Pilih agen tujuan pengalihan.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await transferConversationAction({
        sessionId: session.id,
        targetAgentId: targetAgent,
        serviceCategory,
        reason: reason.trim(),
      });

      if (!res.success || !res.data) {
        setErrorMessage(res.message || "Gagal mengalihkan percakapan.");
        return;
      }

      onTransferSuccess(res.data);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Alihkan Percakapan (Transfer Chat)"
      description="Alihkan percakapan pelanggan ke agen lain atau antrean divisi spesialisasi yang sesuai."
      maxWidth="500px"
    >
      <form onSubmit={handleSubmit}>
        <Flex direction="column" gap="4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={15} />
              </Callout.Icon>
              <Callout.Text>{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          {/* Current Session Context Info */}
          <Box
            p="3"
            style={{
              backgroundColor: "var(--gray-2)",
              borderRadius: "6px",
              border: "1px solid var(--gray-a3)",
            }}
          >
            <Flex justify="between" align="center" wrap="wrap" gap="2">
              <Flex align="center" gap="2">
                <Text size="1" color="gray">
                  Pelanggan:
                </Text>
                <Text size="1" weight="bold">
                  {session.customer.name || session.customer.phoneNumber || "Pelanggan"}
                </Text>
              </Flex>
              <Flex align="center" gap="2">
                <Text size="1" color="gray">
                  Kategori Saat Ini:
                </Text>
                <Badge size="1" variant="surface" color="jade">
                  {session.serviceCategory || "Belum dipilih"}
                </Badge>
              </Flex>
            </Flex>
          </Box>

          {/* Destination Type */}
          <Box>
            <Text as="label" size="2" weight="medium" mb="2" style={{ display: "block" }}>
              Tipe Tujuan Pengalihan
            </Text>
            <RadioGroup.Root
              value={transferType}
              onValueChange={(val) => setTransferType(val as "AGENT" | "QUEUE")}
              disabled={isSubmitting}
            >
              <Flex gap="4">
                <RadioGroup.Item value="AGENT">
                  <Flex align="center" gap="1">
                    <UserCheck size={14} />
                    <span>Ke Agen Spesifik</span>
                  </Flex>
                </RadioGroup.Item>
                <RadioGroup.Item value="QUEUE">
                  <Flex align="center" gap="1">
                    <Users size={14} />
                    <span>Kembalikan ke Antrean Spesialisasi</span>
                  </Flex>
                </RadioGroup.Item>
              </Flex>
            </RadioGroup.Root>
          </Box>

          {/* Target Specialization Category */}
          <Box>
            <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
              Spesialisasi Divisi Layanan <Text color="red">*</Text>
            </Text>
            <Select.Root
              value={serviceCategory}
              onValueChange={(val) => setServiceCategory(val as "PRODUK" | "KULINER")}
              disabled={isSubmitting}
            >
              <Select.Trigger style={{ width: "100%" }} />
              <Select.Content>
                <Select.Item value="PRODUK">Produk (Kemasan / Supermarket / Ritel)</Select.Item>
                <Select.Item value="KULINER">Kuliner (Tea House / Resto / Gerai F&B)</Select.Item>
              </Select.Content>
            </Select.Root>
          </Box>

          {/* Target Specific Agent Selector (when AGENT mode) */}
          {transferType === "AGENT" && (
            <Box>
              <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
                Pilih Agen Tujuan <Text color="red">*</Text>
              </Text>
              {isLoadingAgents ? (
                <Flex align="center" gap="2" py="1">
                  <Loader2 size={14} className="animate-spin" />
                  <Text size="1" color="gray">
                    Memuat daftar agen...
                  </Text>
                </Flex>
              ) : (
                <Select.Root
                  value={selectedAgentId}
                  onValueChange={setSelectedAgentId}
                  disabled={isSubmitting || agents.length === 0}
                >
                  <Select.Trigger style={{ width: "100%" }} />
                  <Select.Content>
                    {agents.map((agent) => (
                      <Select.Item
                        key={agent.id}
                        value={String(agent.id)}
                        disabled={agent.id === session.assignedAgentId}
                      >
                        {agent.name} (@{agent.username})
                        {agent.id === session.assignedAgentId ? " (Sedang menangani)" : ""}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              )}
            </Box>
          )}

          {/* Reason / Transfer Note */}
          <Box>
            <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
              Alasan Pengalihan (Catatan Audit) <Text color="red">*</Text>
            </Text>
            <TextArea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Pelanggan menanyakan menu makanan Tea House Solo Paragon, dialihkan ke divisi Kuliner."
              disabled={isSubmitting}
              rows={3}
              required
              style={{
                fontFamily: "inherit",
                fontSize: "13px",
              }}
            />
            <Text size="1" color="gray" mt="1">
              Catatan ini akan dicatat sebagai pesan sistem di riwayat obrolan untuk transparansi audit.
            </Text>
          </Box>

          {/* Dialog Action Buttons */}
          <Flex justify="end" gap="2" pt="3" style={{ borderTop: "1px solid var(--gray-a4)" }}>
            <Button
              type="button"
              variant="soft"
              color="gray"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="solid" color="jade" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Mengalihkan...</span>
                </>
              ) : (
                <>
                  <ArrowRightLeft size={15} />
                  <span>Alihkan Chat</span>
                </>
              )}
            </Button>
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
