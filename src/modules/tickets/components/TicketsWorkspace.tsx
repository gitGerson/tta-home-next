"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Heading,
  TextField,
  Button,
  Table,
  Badge,
  Callout,
  Select,
  IconButton,
} from "@radix-ui/themes";
import {
  Ticket,
  Search,
  RotateCw,
  Eye,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Layers,
  Inbox,
  Clock,
  ArrowUpRight,
  CheckCheck,
  Archive,
  ChevronLeft,
  ChevronRight,
  Menu,
  Copy,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import {
  listTicketsAction,
  getTicketMetricsAction,
  updateTicketStatusAction,
  updateTicketPriorityAction,
} from "../actions";
import { TicketDetailModal } from "./TicketDetailModal";
import { buildFormAnswerText } from "../utils/form-answers";
import { copyTextToClipboard } from "@/lib/clipboard";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import type {
  TicketDTO,
  TicketStatusType,
  TicketPriorityType,
  TicketMetricsDTO,
} from "../types";
import { realtimeClient } from "@/realtime/client";
import { formatPhoneNumber } from "@/modules/conversations/utils/format";

const STATUS_TABS: { label: string; value: TicketStatusType | "ALL" }[] = [
  { label: "All Tickets", value: "ALL" },
  { label: "New", value: "NEW" },
  { label: "In Progress", value: "IN_PROGRESS" },
  { label: "Escalated", value: "ESCALATED" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "Closed", value: "CLOSED" },
];

const SEQUENTIAL_STATUS_FLOW: Record<
  TicketStatusType,
  {
    nextStatus: TicketStatusType;
    label: string;
    buttonColor: "amber" | "purple" | "green" | "gray";
    icon: typeof Clock;
  } | null
> = {
  NEW: {
    nextStatus: "IN_PROGRESS",
    label: "In Progress",
    buttonColor: "amber",
    icon: Clock,
  },
  // Escalation to HOME only happens through the work-order flow in the ticket
  // detail (server sets ESCALATED after HOME confirms); quick action resolves.
  IN_PROGRESS: {
    nextStatus: "RESOLVED",
    label: "Resolve",
    buttonColor: "green",
    icon: CheckCheck,
  },
  ESCALATED: {
    nextStatus: "RESOLVED",
    label: "Resolve",
    buttonColor: "green",
    icon: CheckCheck,
  },
  RESOLVED: {
    nextStatus: "CLOSED",
    label: "Close Ticket",
    buttonColor: "gray",
    icon: Archive,
  },
  CLOSED: null,
};

export function TicketsWorkspace() {
  const { openMobileSidebar } = useSidebar();
  const [tickets, setTickets] = useState<TicketDTO[]>([]);
  const [metrics, setMetrics] = useState<TicketMetricsDTO>({
    total: 0,
    newCount: 0,
    inProgressCount: 0,
    escalatedCount: 0,
    resolvedCount: 0,
    closedCount: 0,
  });

  const [statusFilter, setStatusFilter] = useState<TicketStatusType | "ALL">("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState<TicketPriorityType | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Detail Modal state
  const [selectedTicket, setSelectedTicket] = useState<TicketDTO | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    ticketId: string;
    ok: boolean;
  } | null>(null);

  const handleCopySubmittedData = async (t: TicketDTO) => {
    const text = buildFormAnswerText(
      t.formData,
      t.formFields,
      t.formTemplateTitle || t.title
    );
    const ok = await copyTextToClipboard(text);
    setCopyFeedback({ ticketId: t.id, ok });
    setTimeout(
      () => setCopyFeedback((cur) => (cur?.ticketId === t.id ? null : cur)),
      2000
    );
  };
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await getTicketMetricsAction();
      if (res.success && res.data) {
        setMetrics(res.data);
      }
    } catch {
      // silently ignore metric polling error
    }
  }, []);

  const fetchTickets = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await listTicketsAction({
        search: search.trim() || undefined,
        status: statusFilter,
        category: categoryFilter === "ALL" ? undefined : categoryFilter,
        priority: priorityFilter === "ALL" ? undefined : priorityFilter,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setTickets(res.data.data);
        setTotalPages(res.data.totalPages);
        setTotalCount(res.data.total);
      } else {
        showFeedback(res.message || "Failed to load tickets.", "error");
      }
    } catch {
      showFeedback("Failed to load tickets.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [search, statusFilter, categoryFilter, priorityFilter, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTickets();
      void fetchMetrics();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchTickets, fetchMetrics]);

  // Real-time synchronization
  useEffect(() => {
    const unsub = realtimeClient.subscribe("tickets:list", (event) => {
      if (event.type === "ticket.created") {
        const newTicket = event.payload as TicketDTO;
        setTickets((prev) => {
          if (prev.some((t) => t.id === newTicket.id)) return prev;
          return [newTicket, ...prev];
        });
        setTotalCount((c) => c + 1);
        void fetchMetrics();
      } else if (event.type === "ticket.updated") {
        const updated = event.payload as TicketDTO;
        setTickets((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        void fetchMetrics();
      }
    });

    const unsubState = realtimeClient.onStateChange((state) => {
      setIsWsConnected(state === "CONNECTED");
    });

    return () => {
      unsub();
      unsubState();
    };
  }, [fetchMetrics]);

  const handleUpdateStatusInline = async (
    ticketId: string,
    newStatus: TicketStatusType
  ) => {
    // Optimistic update
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status: newStatus } : t))
    );
    try {
      const res = await updateTicketStatusAction({ ticketId, status: newStatus });
      if (res.success && res.data) {
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? res.data! : t))
        );
        void fetchMetrics();
        showFeedback(`Ticket status updated to ${newStatus}`);
      } else {
        showFeedback(res.message || "Failed to update status", "error");
        void fetchTickets();
      }
    } catch {
      showFeedback("Failed to update status", "error");
      void fetchTickets();
    }
  };

  const handleUpdatePriorityInline = async (
    ticketId: string,
    newPriority: TicketPriorityType
  ) => {
    // Optimistic update
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, priority: newPriority } : t))
    );
    try {
      const res = await updateTicketPriorityAction({ ticketId, priority: newPriority });
      if (res.success && res.data) {
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? res.data! : t))
        );
        showFeedback(`Ticket priority updated to ${newPriority}`);
      } else {
        showFeedback(res.message || "Failed to update priority", "error");
        void fetchTickets();
      }
    } catch {
      showFeedback("Failed to update priority", "error");
      void fetchTickets();
    }
  };

  const [confirmStatusChange, setConfirmStatusChange] = useState<{
    ticketId: string;
    ticketNumber: string;
    fromStatus: TicketStatusType;
    toStatus: TicketStatusType;
  } | null>(null);

  const [confirmPriorityChange, setConfirmPriorityChange] = useState<{
    ticketId: string;
    ticketNumber: string;
    fromPriority: TicketPriorityType;
    toPriority: TicketPriorityType;
  } | null>(null);

  const [isConfirmingAction, setIsConfirmingAction] = useState(false);

  const executeConfirmedStatusChange = async () => {
    if (!confirmStatusChange) return;
    setIsConfirmingAction(true);
    const { ticketId, toStatus } = confirmStatusChange;
    try {
      await handleUpdateStatusInline(ticketId, toStatus);
    } finally {
      setIsConfirmingAction(false);
      setConfirmStatusChange(null);
    }
  };

  const executeConfirmedPriorityChange = async () => {
    if (!confirmPriorityChange) return;
    setIsConfirmingAction(true);
    const { ticketId, toPriority } = confirmPriorityChange;
    try {
      await handleUpdatePriorityInline(ticketId, toPriority);
    } finally {
      setIsConfirmingAction(false);
      setConfirmPriorityChange(null);
    }
  };

  return (
    <Box p={{ initial: "4", sm: "6" }} className="w-full space-y-5">
      {/* Workspace Header */}
      <Flex direction="column" gap="1.5">
        <Flex justify="between" align="center" className="w-full" gap="2">
          <Flex align="center" gap="2" style={{ minWidth: 0, flex: 1 }}>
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

            <Flex align="center" gap="2" style={{ minWidth: 0, flex: 1 }}>
              <Ticket size={20} className="text-emerald-600 shrink-0" />
              <Heading
                as="h1"
                size={{ initial: "4", sm: "5" }}
                weight="bold"
                className="text-neutral-900 truncate"
                style={{ lineHeight: 1 }}
              >
                <span className="inline sm:hidden">Support Tickets</span>
                <span className="hidden sm:inline">Customer Support Tickets</span>
              </Heading>

              {/* Live Dot on Mobile, Full Badge on Desktop */}
              <span
                title={isWsConnected ? "Live" : "Connecting..."}
                className="sm:hidden shrink-0"
                style={{
                  width: "7px",
                  height: "7px",
                  borderRadius: "9999px",
                  backgroundColor: isWsConnected ? "var(--jade-9)" : "var(--gray-7)",
                  display: "inline-block",
                }}
              />
              <div className="hidden sm:inline-flex shrink-0">
                <Badge size="1" color={isWsConnected ? "green" : "gray"} variant="soft">
                  {isWsConnected ? "Live" : "Connecting..."}
                </Badge>
              </div>
            </Flex>
          </Flex>

          {/* Repositioned Refresh Button: Top Right! */}
          <IconButton
            variant="soft"
            color="gray"
            size="2"
            onClick={() => {
              fetchTickets();
              fetchMetrics();
            }}
            disabled={isLoading}
            title="Refresh Tickets"
            style={{ flexShrink: 0 }}
          >
            <RotateCw size={15} className={isLoading ? "animate-spin" : ""} />
          </IconButton>
        </Flex>

        <Text size="2" color="gray">
          Track, assign, and resolve customer complaints, product defects, and restaurant inquiries.
        </Text>
      </Flex>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard
          label="Total Tickets"
          count={metrics.total}
          icon={Layers}
          color="gray"
          active={statusFilter === "ALL"}
          onClick={() => {
            setStatusFilter("ALL");
            setPage(1);
          }}
        />
        <MetricCard
          label="New"
          count={metrics.newCount}
          icon={Inbox}
          color="blue"
          active={statusFilter === "NEW"}
          onClick={() => {
            setStatusFilter("NEW");
            setPage(1);
          }}
        />
        <MetricCard
          label="In Progress"
          count={metrics.inProgressCount}
          icon={Clock}
          color="amber"
          active={statusFilter === "IN_PROGRESS"}
          onClick={() => {
            setStatusFilter("IN_PROGRESS");
            setPage(1);
          }}
        />
        <MetricCard
          label="Escalated"
          count={metrics.escalatedCount}
          icon={ArrowUpRight}
          color="purple"
          active={statusFilter === "ESCALATED"}
          onClick={() => {
            setStatusFilter("ESCALATED");
            setPage(1);
          }}
        />
        <MetricCard
          label="Resolved"
          count={metrics.resolvedCount}
          icon={CheckCheck}
          color="green"
          active={statusFilter === "RESOLVED"}
          onClick={() => {
            setStatusFilter("RESOLVED");
            setPage(1);
          }}
        />
        <MetricCard
          label="Closed"
          count={metrics.closedCount}
          icon={Archive}
          color="gray"
          active={statusFilter === "CLOSED"}
          onClick={() => {
            setStatusFilter("CLOSED");
            setPage(1);
          }}
        />
      </div>

      {/* Feedback banner */}
      {feedback && (
        <Callout.Root
          color={feedback.type === "success" ? "green" : "red"}
          size="1"
        >
          <Callout.Icon>
            {feedback.type === "success" ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertCircle size={16} />
            )}
          </Callout.Icon>
          <Callout.Text>{feedback.text}</Callout.Text>
        </Callout.Root>
      )}

      {/* Filter & Search Bar */}
      <Flex gap="3" align="center" wrap="wrap" className="bg-neutral-50/70 p-3 rounded-xl border border-neutral-200/80">
        <Box className="flex-1 min-w-[240px]">
          <TextField.Root
            placeholder="Search by ticket #, customer, phone, or title..."
            size="2"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          >
            <TextField.Slot>
              <Search size={15} className="text-neutral-400" />
            </TextField.Slot>
          </TextField.Root>
        </Box>

        <Box className="w-40">
          <Select.Root
            size="2"
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val as TicketStatusType | "ALL");
              setPage(1);
            }}
          >
            <Select.Trigger placeholder="Status" className="w-full" />
            <Select.Content>
              {STATUS_TABS.map((tab) => (
                <Select.Item key={tab.value} value={tab.value}>
                  {tab.label}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        </Box>

        <Box className="w-36">
          <Select.Root
            size="2"
            value={categoryFilter}
            onValueChange={(val) => {
              setCategoryFilter(val);
              setPage(1);
            }}
          >
            <Select.Trigger placeholder="Category" className="w-full" />
            <Select.Content>
              <Select.Item value="ALL">All Categories</Select.Item>
              <Select.Item value="GENERAL">General</Select.Item>
              <Select.Item value="PRODUK">Produk</Select.Item>
              <Select.Item value="KULINER">Kuliner</Select.Item>
            </Select.Content>
          </Select.Root>
        </Box>

        <Box className="w-36">
          <Select.Root
            size="2"
            value={priorityFilter}
            onValueChange={(val) => {
              setPriorityFilter(val as TicketPriorityType | "ALL");
              setPage(1);
            }}
          >
            <Select.Trigger placeholder="Priority" className="w-full" />
            <Select.Content>
              <Select.Item value="ALL">All Priorities</Select.Item>
              <Select.Item value="LOW">Low</Select.Item>
              <Select.Item value="MEDIUM">Medium</Select.Item>
              <Select.Item value="HIGH">High</Select.Item>
              <Select.Item value="URGENT">Urgent</Select.Item>
            </Select.Content>
          </Select.Root>
        </Box>
      </Flex>

      {/* Tickets Table */}
      <Box className="border border-neutral-200 rounded-xl overflow-hidden bg-white shadow-xs">
        <div className="overflow-x-auto w-full scrollbar-thin">
          <Table.Root variant="surface" className="min-w-[720px]">
          <Table.Header>
            <Table.Row className="bg-neutral-50/80">
              <Table.ColumnHeaderCell className="w-44 whitespace-nowrap">Ticket #</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-44">Customer</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Issue / Form</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-32">Assigned To</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-24 text-center">Category</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-28 text-center">Priority</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-28 text-center">Status</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-64 text-right">Action</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>

          <Table.Body>
            {isLoading && tickets.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={8} className="h-44 text-center">
                  <Flex align="center" justify="center" direction="column" gap="2">
                    <Loader2 size={24} className="animate-spin text-emerald-600" />
                    <Text size="2" className="text-neutral-500">
                      Loading tickets...
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : tickets.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={8} className="h-44 text-center">
                  <Flex align="center" justify="center" direction="column" gap="2">
                    <Ticket size={28} className="text-neutral-300" />
                    <Text size="2" weight="medium" className="text-neutral-700">
                      No tickets found
                    </Text>
                    <Text size="1" className="text-neutral-500 max-w-sm">
                      {search || statusFilter !== "ALL" || categoryFilter !== "ALL"
                        ? "Try clearing or adjusting filters to find relevant tickets."
                        : "Customer complaints and intake forms will appear here once submitted."}
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : (
              tickets.map((t) => (
                <Table.Row
                  key={t.id}
                  className="hover:bg-neutral-50/60 transition-colors cursor-pointer"
                  onClick={() => {
                    setSelectedTicket(t);
                    setIsDetailOpen(true);
                  }}
                >
                  <Table.Cell className="whitespace-nowrap">
                    <span className="whitespace-nowrap inline-block font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200/80 select-all tracking-tight">
                      {t.ticketNumber}
                    </span>
                  </Table.Cell>

                  <Table.Cell>
                    <Flex direction="column">
                      <span className="text-xs font-semibold text-neutral-900">
                        {t.customerName}
                      </span>
                      {t.customerPhone && (
                        <span className="text-[11px] text-neutral-400 truncate max-w-[160px]" title={t.customerPhone}>
                          {formatPhoneNumber(t.customerPhone)}
                        </span>
                      )}
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    <Flex direction="column" gap="1">
                      <span className="text-xs font-medium text-neutral-800 line-clamp-1">
                        {t.title}
                      </span>
                      {t.formTemplateTitle && (
                        <span className="text-[11px] text-neutral-500 line-clamp-1">
                          via {t.formTemplateTitle}
                        </span>
                      )}
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    <span className="text-xs text-neutral-700">
                      {t.assignedAgentName || (
                        <span className="text-neutral-400 italic">Unassigned</span>
                      )}
                    </span>
                  </Table.Cell>

                  <Table.Cell className="text-center">
                    <Badge
                      size="1"
                      color={
                        t.category === "PRODUK"
                          ? "indigo"
                          : t.category === "KULINER"
                          ? "orange"
                          : "gray"
                      }
                      variant="soft"
                    >
                      {t.category}
                    </Badge>
                  </Table.Cell>

                  <Table.Cell className="text-center" onClick={(e) => e.stopPropagation()}>
                    <Select.Root
                      size="1"
                      value={t.priority}
                      onValueChange={(val) => {
                        const newPriority = val as TicketPriorityType;
                        if (newPriority !== t.priority) {
                          setConfirmPriorityChange({
                            ticketId: t.id,
                            ticketNumber: t.ticketNumber,
                            fromPriority: t.priority,
                            toPriority: newPriority,
                          });
                        }
                      }}
                    >
                      <Select.Trigger
                        variant="soft"
                        radius="full"
                        color={
                          t.priority === "URGENT"
                            ? "red"
                            : t.priority === "HIGH"
                            ? "amber"
                            : t.priority === "MEDIUM"
                            ? "blue"
                            : "gray"
                        }
                        className="cursor-pointer font-bold uppercase text-[10px] tracking-wider px-2"
                      />
                      <Select.Content>
                        <Select.Item value="LOW">LOW</Select.Item>
                        <Select.Item value="MEDIUM">MEDIUM</Select.Item>
                        <Select.Item value="HIGH">HIGH</Select.Item>
                        <Select.Item value="URGENT">URGENT</Select.Item>
                      </Select.Content>
                    </Select.Root>
                  </Table.Cell>

                  <Table.Cell className="text-center">
                    <Badge
                      size="1"
                      variant="soft"
                      color={
                        t.status === "NEW"
                          ? "blue"
                          : t.status === "IN_PROGRESS"
                          ? "amber"
                          : t.status === "ESCALATED"
                          ? "purple"
                          : t.status === "RESOLVED"
                          ? "green"
                          : "gray"
                      }
                      className="font-bold uppercase text-[10px] tracking-wider px-2"
                    >
                      {t.status.replace("_", " ")}
                    </Badge>
                  </Table.Cell>

                  <Table.Cell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Flex gap="2" justify="end" align="center">
                      {(() => {
                        const nextFlow = SEQUENTIAL_STATUS_FLOW[t.status];
                        if (!nextFlow) return null;
                        const FlowIcon = nextFlow.icon;
                        return (
                          <Button
                            size="1"
                            variant="surface"
                            color={nextFlow.buttonColor}
                            className="cursor-pointer font-medium text-xs whitespace-nowrap shadow-2xs"
                            onClick={() => {
                              setConfirmStatusChange({
                                ticketId: t.id,
                                ticketNumber: t.ticketNumber,
                                fromStatus: t.status,
                                toStatus: nextFlow.nextStatus,
                              });
                            }}
                          >
                            <FlowIcon size={12} className="mr-1" />
                            {nextFlow.label}
                          </Button>
                        );
                      })()}

                      {(() => {
                        const feedback =
                          copyFeedback?.ticketId === t.id ? copyFeedback : null;
                        return (
                          <Button
                            size="1"
                            variant="soft"
                            color={feedback ? (feedback.ok ? "jade" : "red") : "gray"}
                            className="cursor-pointer whitespace-nowrap"
                            title="Copy submitted form data as text"
                            disabled={Object.keys(t.formData || {}).length === 0}
                            onClick={() => handleCopySubmittedData(t)}
                          >
                            {feedback?.ok ? (
                              <CheckCircle2 size={13} className="mr-1" />
                            ) : (
                              <Copy size={13} className="mr-1" />
                            )}
                            {feedback ? (feedback.ok ? "Copied" : "Failed") : "Copy"}
                          </Button>
                        );
                      })()}

                      <Button
                        size="1"
                        variant="soft"
                        color="gray"
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedTicket(t);
                          setIsDetailOpen(true);
                        }}
                      >
                        <Eye size={13} className="mr-1" />
                        View
                      </Button>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ))
            )}
          </Table.Body>
        </Table.Root>
        </div>

        {/* Pagination & Count footer */}
        {totalCount > 0 && (
          <Flex
            justify="between"
            align="center"
            wrap="wrap"
            gap="3"
            className="p-3 bg-neutral-50/70 border-t border-neutral-200 text-xs text-neutral-500"
          >
            <span>
              Menampilkan <strong>{tickets.length}</strong> dari <strong>{totalCount}</strong> tiket
            </span>

            <Flex align="center" gap="2">
              <Button
                size="1"
                variant="surface"
                color="gray"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="cursor-pointer"
              >
                <ChevronLeft size={13} />
                <span>Prev</span>
              </Button>

              <Flex align="center" gap="1">
                {Array.from({ length: Math.min(totalPages, 5) }).map((_, idx) => {
                  const pNum = idx + 1;
                  const isActive = pNum === page;
                  return (
                    <Button
                      key={pNum}
                      size="1"
                      variant={isActive ? "solid" : "soft"}
                      color={isActive ? "jade" : "gray"}
                      onClick={() => setPage(pNum)}
                      className="cursor-pointer tabular-nums"
                    >
                      {pNum}
                    </Button>
                  );
                })}
                {totalPages > 5 && (
                  <span className="text-neutral-400 px-1">... {totalPages}</span>
                )}
              </Flex>

              <Button
                size="1"
                variant="surface"
                color="gray"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={13} />
              </Button>
            </Flex>
          </Flex>
        )}
      </Box>

      {/* Ticket Details & Audit Modal */}
      <TicketDetailModal
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        ticket={selectedTicket}
        onTicketUpdated={(updated) => {
          setSelectedTicket(updated);
          setTickets((prev) =>
            prev.map((t) => (t.id === updated.id ? updated : t))
          );
          fetchMetrics();
        }}
      />

      {/* Inline Status Change Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmStatusChange)}
        onOpenChange={(open) => !open && setConfirmStatusChange(null)}
        title="Confirm Status Change"
        description={`Are you sure you want to change the status of ticket "${confirmStatusChange?.ticketNumber}" from ${confirmStatusChange?.fromStatus.replace("_", " ")} to ${confirmStatusChange?.toStatus.replace("_", " ")}?`}
        confirmLabel="Update Status"
        cancelLabel="Cancel"
        color={
          confirmStatusChange?.toStatus === "RESOLVED"
            ? "jade"
            : confirmStatusChange?.toStatus === "ESCALATED"
            ? "purple"
            : confirmStatusChange?.toStatus === "IN_PROGRESS"
            ? "amber"
            : confirmStatusChange?.toStatus === "CLOSED"
            ? "gray"
            : "blue"
        }
        busy={isConfirmingAction}
        onConfirm={executeConfirmedStatusChange}
      />

      {/* Inline Priority Change Confirmation */}
      <ConfirmDialog
        open={Boolean(confirmPriorityChange)}
        onOpenChange={(open) => !open && setConfirmPriorityChange(null)}
        title="Confirm Priority Change"
        description={`Are you sure you want to change the priority of ticket "${confirmPriorityChange?.ticketNumber}" from ${confirmPriorityChange?.fromPriority} to ${confirmPriorityChange?.toPriority}?`}
        confirmLabel="Update Priority"
        cancelLabel="Cancel"
        color={
          confirmPriorityChange?.toPriority === "URGENT"
            ? "red"
            : confirmPriorityChange?.toPriority === "HIGH"
            ? "amber"
            : "blue"
        }
        busy={isConfirmingAction}
        onConfirm={executeConfirmedPriorityChange}
      />
    </Box>
  );
}

function MetricCard({
  label,
  count,
  icon: Icon,
  color,
  active,
  onClick,
}: {
  label: string;
  count: number;
  icon: typeof Ticket;
  color: "gray" | "blue" | "amber" | "purple" | "green";
  active: boolean;
  onClick: () => void;
}) {
  const iconColor =
    color === "blue"
      ? "text-blue-500"
      : color === "amber"
      ? "text-amber-500"
      : color === "purple"
      ? "text-purple-500"
      : color === "green"
      ? "text-green-500"
      : "text-neutral-400";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
        active
          ? "bg-white border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs"
          : "bg-white border-neutral-200/80 hover:border-neutral-300"
      }`}
    >
      <Flex justify="between" align="center" className="mb-1">
        <span className="text-[11px] font-medium text-neutral-500">{label}</span>
        <Icon size={14} className={iconColor} />
      </Flex>
      <div className="text-xl font-bold tabular-nums text-neutral-900">
        {count}
      </div>
    </button>
  );
}
