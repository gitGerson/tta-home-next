"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Box,
  Flex,
  Text,
  Button,
  Table,
  Badge,
  Callout,
  Select,
  TextField,
  IconButton,
} from "@radix-ui/themes";
import {
  UserCheck,
  Plus,
  Search,
  RotateCw,
  Edit2,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Headphones,
  Calendar,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { GeneralOfficeHoursCard } from "./GeneralOfficeHoursCard";
import { AgentModal } from "./AgentModal";
import { listAgentsAction, listCandidateUsersAction, removeAgentAction } from "../actions";
import type { AgentDTO, CandidateUserDTO } from "../types";

export function AgentsTab() {
  const [agents, setAgents] = useState<AgentDTO[]>([]);
  const [candidates, setCandidates] = useState<CandidateUserDTO[]>([]);
  const [search, setSearch] = useState("");
  const [specFilter, setSpecFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentDTO | null>(null);

  // Delete confirm state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [agentToDelete, setAgentToDelete] = useState<AgentDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      const [agentsRes, candidatesRes] = await Promise.all([
        listAgentsAction(),
        listCandidateUsersAction(),
      ]);

      if (agentsRes.success && agentsRes.data) {
        setAgents(agentsRes.data);
      } else {
        setFeedback({ type: "error", text: agentsRes.message || "Gagal memuat daftar agent." });
      }

      if (candidatesRes.success && candidatesRes.data) {
        setCandidates(candidatesRes.data);
      }
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan sistem saat memuat data." });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      const matchSearch =
        search === "" ||
        a.name.toLowerCase().includes(search.toLowerCase()) ||
        a.email.toLowerCase().includes(search.toLowerCase()) ||
        a.username.toLowerCase().includes(search.toLowerCase());

      const matchSpec = specFilter === "ALL" || a.specialization === specFilter;

      return matchSearch && matchSpec;
    });
  }, [agents, search, specFilter]);

  const handleOpenAdd = () => {
    setSelectedAgent(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (agent: AgentDTO) => {
    setSelectedAgent(agent);
    setIsModalOpen(true);
  };

  const handleOpenDelete = (agent: AgentDTO) => {
    setAgentToDelete(agent);
    setIsDeleteOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!agentToDelete) return;

    setIsDeleting(true);
    try {
      const res = await removeAgentAction(agentToDelete.userId);
      if (res.success) {
        setAgents((prev) => prev.filter((a) => a.userId !== agentToDelete.userId));
        setCandidates((prev) =>
          prev.map((c) =>
            c.id === agentToDelete.userId ? { ...c, isAlreadyAgent: false, currentSpecialization: null } : c
          )
        );
        setFeedback({ type: "success", text: `Status agent ${agentToDelete.name} berhasil dihapus.` });
        setTimeout(() => setFeedback(null), 3500);
      } else {
        setFeedback({ type: "error", text: res.message || "Gagal melepas status agent." });
      }
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan saat menghapus status agent." });
    } finally {
      setIsDeleting(false);
      setIsDeleteOpen(false);
      setAgentToDelete(null);
    }
  };

  const handleModalSuccess = (saved: AgentDTO, isNew: boolean) => {
    if (isNew) {
      setAgents((prev) => [...prev, saved]);
    } else {
      setAgents((prev) => prev.map((a) => (a.userId === saved.userId ? saved : a)));
    }
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === saved.userId ? { ...c, isAlreadyAgent: true, currentSpecialization: saved.specialization } : c
      )
    );
    setFeedback({
      type: "success",
      text: isNew ? `Agent ${saved.name} berhasil ditambahkan.` : `Data agent ${saved.name} berhasil diperbarui.`,
    });
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <Box className="space-y-6">
      {/* 1. General Office Hours & Outside Response Card */}
      <GeneralOfficeHoursCard />

      {/* 2. Agents Management Card */}
      <Box className="bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
        {/* Header & Add Button */}
        <Flex justify="between" align="center" wrap="wrap" gap="3">
          <div>
            <Flex align="center" gap="2">
              <Headphones className="w-4 h-4 text-emerald-700" />
              <Text size="3" weight="bold" className="text-neutral-900">
                Daftar Agent Layanan (Round-Robin)
              </Text>
            </Flex>
            <Text size="1" color="gray" className="mt-0.5">
              Staf yang bertugas menerima distribusi chat otomatis sesuai spesialisasi Produk & Kuliner.
            </Text>
          </div>

          <Flex align="center" gap="2">
            <Button
              size="2"
              variant="soft"
              color="gray"
              onClick={() => void loadData()}
              disabled={isLoading}
              className="!rounded-xl cursor-pointer"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button
              size="2"
              onClick={handleOpenAdd}
              className="!bg-emerald-700 hover:!bg-emerald-800 text-white !rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Agent</span>
            </Button>
          </Flex>
        </Flex>

        {/* Feedback alert */}
        {feedback && (
          <Callout.Root
            size="1"
            color={feedback.type === "success" ? "green" : "red"}
            className="!rounded-xl"
          >
            <Callout.Icon>
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5" />
              )}
            </Callout.Icon>
            <Callout.Text className="text-xs">{feedback.text}</Callout.Text>
          </Callout.Root>
        )}

        {/* Filters */}
        <Flex gap="3" wrap="wrap" align="center">
          <div className="flex-1 min-w-[200px] max-w-sm">
            <TextField.Root
              size="2"
              placeholder="Cari nama, email, atau username..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="!rounded-xl text-xs"
            >
              <TextField.Slot>
                <Search size={14} className="text-neutral-400" />
              </TextField.Slot>
            </TextField.Root>
          </div>

          <div className="w-48">
            <Select.Root
              size="2"
              value={specFilter}
              onValueChange={setSpecFilter}
            >
              <Select.Trigger className="w-full !rounded-xl text-xs" />
              <Select.Content position="popper" className="w-[var(--radix-select-trigger-width)]">
                <Select.Item value="ALL">Semua Spesialisasi</Select.Item>
                <Select.Item value="PRODUK">Kategori Produk</Select.Item>
                <Select.Item value="KULINER">Kategori Kuliner</Select.Item>
              </Select.Content>
            </Select.Root>
          </div>
        </Flex>

        {/* Agents Table */}
        <div className="border border-neutral-200/90 rounded-xl overflow-hidden">
          <Table.Root size="2">
            <Table.Header className="bg-neutral-50/70">
              <Table.Row>
                <Table.ColumnHeaderCell className="text-xs font-semibold text-neutral-700">
                  Agent
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="text-xs font-semibold text-neutral-700">
                  Kategori Spesialisasi
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="text-xs font-semibold text-neutral-700">
                  Jam Operasional
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="text-xs font-semibold text-neutral-700 text-center">
                  Chat Aktif
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="text-xs font-semibold text-neutral-700 text-right">
                  Aksi
                </Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>

            <Table.Body>
              {isLoading ? (
                <Table.Row>
                  <Table.Cell colSpan={5} className="text-center py-10 text-neutral-400 text-xs">
                    <Flex justify="center" align="center" gap="2">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                      <span>Memuat daftar agent...</span>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ) : filteredAgents.length === 0 ? (
                <Table.Row>
                  <Table.Cell colSpan={5} className="text-center py-10 text-neutral-400 text-xs">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <UserCheck className="w-8 h-8 text-neutral-300" />
                      <span className="font-medium text-neutral-600">Belum ada agent yang dikonfigurasi</span>
                      <span className="text-[11px] text-neutral-400">
                        Klik tombol &ldquo;Tambah Agent&rdquo; di atas untuk mendaftarkan staf layanan.
                      </span>
                    </div>
                  </Table.Cell>
                </Table.Row>
              ) : (
                filteredAgents.map((agent) => (
                  <Table.Row key={agent.userId} className="hover:bg-neutral-50/50 transition-colors">
                    {/* User Profile */}
                    <Table.Cell className="text-xs">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">
                          {agent.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-neutral-900 truncate">{agent.name}</p>
                          <p className="text-[11px] text-neutral-500 truncate">{agent.email}</p>
                        </div>
                      </div>
                    </Table.Cell>

                    {/* Specialization */}
                    <Table.Cell className="text-xs">
                      {agent.specialization === "PRODUK" ? (
                        <Badge color="green" variant="soft" className="!rounded-md font-semibold text-[11px]">
                          PRODUK
                        </Badge>
                      ) : agent.specialization === "KULINER" ? (
                        <Badge color="amber" variant="soft" className="!rounded-md font-semibold text-[11px]">
                          KULINER
                        </Badge>
                      ) : (
                        <Badge color="purple" variant="soft" className="!rounded-md font-semibold text-[11px]">
                          SEMUA (ALL)
                        </Badge>
                      )}
                    </Table.Cell>

                    {/* Working Hours Mode */}
                    <Table.Cell className="text-xs">
                      {agent.useCustomHours ? (
                        <div className="flex items-center gap-1.5 text-neutral-700">
                          <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="text-[11px] font-medium">Jadwal Khusus Agen</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-neutral-500">
                          Mengikuti Jam Umum
                        </span>
                      )}
                    </Table.Cell>

                    {/* Active Chats */}
                    <Table.Cell className="text-xs text-center font-mono">
                      <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-bold text-[11px]">
                        {agent.activeSessionsCount}
                      </span>
                    </Table.Cell>

                    {/* Actions */}
                    <Table.Cell className="text-right">
                      <Flex justify="end" gap="1">
                        <IconButton
                          size="1"
                          variant="ghost"
                          color="gray"
                          onClick={() => handleOpenEdit(agent)}
                          title="Edit Agent"
                          className="cursor-pointer"
                        >
                          <Edit2 size={13} />
                        </IconButton>
                        <IconButton
                          size="1"
                          variant="ghost"
                          color="red"
                          onClick={() => handleOpenDelete(agent)}
                          title="Hapus Agent"
                          className="cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </IconButton>
                      </Flex>
                    </Table.Cell>
                  </Table.Row>
                ))
              )}
            </Table.Body>
          </Table.Root>
        </div>
      </Box>

      {/* Modal Tambah / Edit Agent */}
      <AgentModal
        key={selectedAgent ? `agent_${selectedAgent.userId}` : isModalOpen ? "agent_open_new" : "agent_closed"}
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        agent={selectedAgent}
        candidateUsers={candidates}
        onSuccess={handleModalSuccess}
      />

      {/* Confirm Dialog Hapus Status Agent */}
      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Lepas Status Agent?"
        description={`Apakah Anda yakin ingin melepas status agent untuk "${agentToDelete?.name}"? Akun user tetap ada, namun tidak akan menerima pembagian chat otomatis lagi.`}
        confirmLabel="Ya, Lepas Status"
        cancelLabel="Batal"
        color="red"
        busy={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </Box>
  );
}
