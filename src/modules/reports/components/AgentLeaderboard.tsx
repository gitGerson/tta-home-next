"use client";

import { useState } from "react";
import { Flex, Text, Badge, Avatar, Button, Table } from "@radix-ui/themes";
import { Users, ChevronLeft, ChevronRight } from "lucide-react";
import type { AgentWorkloadDTO } from "../types";

interface AgentLeaderboardProps {
  agents: AgentWorkloadDTO[];
}

export function AgentLeaderboard({ agents }: AgentLeaderboardProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(agents.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const visibleAgents = agents.slice(startIndex, startIndex + pageSize);

  return (
    <div className="p-4 sm:p-5 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col gap-4 w-full">
      <Flex justify="between" align="center" wrap="wrap" gap="3">
        <Flex align="center" gap="3">
          <div className="p-2 bg-neutral-100 text-neutral-700 rounded-lg shrink-0">
            <Users size={16} />
          </div>
          <div className="flex flex-col gap-0.5">
            <Text as="p" size="3" weight="bold" className="text-neutral-900">
              Beban Kerja & Performa Agen
            </Text>
            <Text as="p" size="1" className="text-neutral-500">
              Distribusi penanganan tiket dan percakapan aktif per agen
            </Text>
          </div>
        </Flex>

        <Badge size="1" color="gray" variant="surface">
          {agents.length} Agen Terdaftar
        </Badge>
      </Flex>

      {/* Agents Table */}
      <div className="overflow-x-auto w-full scrollbar-thin">
        <Table.Root variant="surface" size="2" className="min-w-[560px]">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>Nama Agen</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Spesialisasi</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell align="right">Tiket Ditangani</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell align="right">Tiket Selesai</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell align="right">Tingkat Selesai</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell align="right">Live Chat Aktif</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>

        <Table.Body>
          {agents.length === 0 ? (
            <Table.Row>
              <Table.Cell colSpan={6} align="center" className="py-6 text-neutral-400 italic">
                Belum ada data aktivitas agen.
              </Table.Cell>
            </Table.Row>
          ) : (
            visibleAgents.map((agent) => {
              const completionPct =
                agent.assignedTickets > 0
                  ? Math.round((agent.resolvedTickets / agent.assignedTickets) * 100)
                  : 0;

              return (
                <Table.Row key={agent.agentId} align="center">
                  {/* Agent Info */}
                  <Table.Cell>
                    <Flex align="center" gap="3">
                      <Avatar
                        size="2"
                        fallback={agent.name.slice(0, 2).toUpperCase()}
                        color="jade"
                      />
                      <div className="flex flex-col gap-0.5">
                        <Text as="p" size="2" weight="medium" className="text-neutral-900 leading-tight">
                          {agent.name}
                        </Text>
                        <Text as="p" size="1" className="text-neutral-400 text-[11px]">
                          @{agent.username}
                        </Text>
                      </div>
                    </Flex>
                  </Table.Cell>

                  {/* Specialization */}
                  <Table.Cell>
                    <Badge
                      size="1"
                      variant="soft"
                      color={
                        agent.specialization === "PRODUK"
                          ? "indigo"
                          : agent.specialization === "KULINER"
                          ? "orange"
                          : "gray"
                      }
                    >
                      {agent.specialization}
                    </Badge>
                  </Table.Cell>

                  {/* Assigned Tickets */}
                  <Table.Cell align="right" className="font-medium text-neutral-900 tabular-nums">
                    {agent.assignedTickets}
                  </Table.Cell>

                  {/* Resolved Tickets */}
                  <Table.Cell align="right" className="font-medium text-emerald-700 tabular-nums">
                    {agent.resolvedTickets}
                  </Table.Cell>

                  {/* Completion % */}
                  <Table.Cell align="right" className="tabular-nums">
                    <Badge
                      size="1"
                      variant="surface"
                      color={
                        completionPct >= 80
                          ? "green"
                          : completionPct >= 50
                          ? "amber"
                          : "gray"
                      }
                    >
                      {completionPct}%
                    </Badge>
                  </Table.Cell>

                  {/* Active Chats */}
                  <Table.Cell align="right" className="tabular-nums">
                    {agent.activeChats > 0 ? (
                      <Flex justify="end" align="center" gap="2" className="text-emerald-600 font-semibold text-xs">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span>{agent.activeChats} sesi</span>
                      </Flex>
                    ) : (
                      <span className="text-neutral-400 text-xs">0</span>
                    )}
                  </Table.Cell>
                </Table.Row>
              );
            })
          )}
        </Table.Body>
      </Table.Root>
      </div>

      {/* Pagination Footer (Always visible when agents exist) */}
      {agents.length > 0 && (
        <Flex
          justify="between"
          align="center"
          wrap="wrap"
          gap="3"
          className="pt-2 text-xs text-neutral-500"
        >
          <span>
            Menampilkan <strong>{startIndex + 1}–{Math.min(startIndex + pageSize, agents.length)}</strong> dari{" "}
            <strong>{agents.length}</strong> agen
          </span>

          <Flex align="center" gap="2">
            <Button
              size="1"
              variant="surface"
              color="gray"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => p - 1)}
              className="cursor-pointer"
            >
              <ChevronLeft size={13} />
              <span>Prev</span>
            </Button>

            <Flex align="center" gap="1">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const pNum = idx + 1;
                const isActive = pNum === currentPage;
                return (
                  <Button
                    key={pNum}
                    size="1"
                    variant={isActive ? "solid" : "soft"}
                    color={isActive ? "jade" : "gray"}
                    onClick={() => setCurrentPage(pNum)}
                    className="cursor-pointer tabular-nums"
                  >
                    {pNum}
                  </Button>
                );
              })}
            </Flex>

            <Button
              size="1"
              variant="surface"
              color="gray"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => p + 1)}
              className="cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight size={13} />
            </Button>
          </Flex>
        </Flex>
      )}
    </div>
  );
}
