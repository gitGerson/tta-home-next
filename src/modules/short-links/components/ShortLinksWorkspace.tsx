"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Heading,
  IconButton,
  Popover,
  Select,
  Switch,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Columns3,
  Copy,
  Filter,
  Link2,
  Menu,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { AppDialog } from "@/components/overlays/AppDialog";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  deleteShortLinkAction,
  forceDeleteShortLinkAction,
  listShortLinksAction,
  restoreShortLinkAction,
  toggleShortLinkActiveAction,
} from "../actions";
import type { ShortLinkDTO } from "../types";
import { ShortLinkModal } from "./ShortLinkModal";

interface ShortLinksWorkspaceProps {
  initialItems: ShortLinkDTO[];
  initialTrashCount: number;
  canManage: boolean;
  canDelete: boolean;
}

type SortKey = "clicks" | "createdByName" | "isActive" | "createdAt" | "name";
type SortDir = "asc" | "desc";

type ColumnKey =
  | "no"
  | "redirectLink"
  | "clicks"
  | "createdByName"
  | "isActive"
  | "createdAt";

const COLUMN_OPTIONS: { key: ColumnKey; label: string }[] = [
  { key: "no", label: "No" },
  { key: "redirectLink", label: "Redirect Link" },
  { key: "clicks", label: "Clicks" },
  { key: "createdByName", label: "Created By" },
  { key: "isActive", label: "Status" },
  { key: "createdAt", label: "Created" },
];

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function shortDisplayHost(shortUrl: string): string {
  return shortUrl.replace(/^https?:\/\//i, "");
}

export function ShortLinksWorkspace({
  initialItems,
  initialTrashCount,
  canManage,
  canDelete,
}: ShortLinksWorkspaceProps) {
  const { openMobileSidebar } = useSidebar();

  const [items, setItems] = useState<ShortLinkDTO[]>(initialItems);
  const [trashItems, setTrashItems] = useState<ShortLinkDTO[]>([]);
  const [trashCount, setTrashCount] = useState(initialTrashCount);
  const [loading, setLoading] = useState(false);

  // Header controls
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [colFilterName, setColFilterName] = useState("");
  const [colFilterClicks, setColFilterClicks] = useState("");
  const [colFilterCreator, setColFilterCreator] = useState("");
  const [colFilterStatus, setColFilterStatus] = useState<"all" | "active" | "inactive">("all");
  const [colFilterDate, setColFilterDate] = useState("");

  // Column visibility (Redirect Link hidden by default, like reference)
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
    no: true,
    redirectLink: false,
    clicks: true,
    createdByName: true,
    isActive: true,
    createdAt: true,
  });

  // Sort & Pagination
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ShortLinkDTO | null>(null);
  const [detailLink, setDetailLink] = useState<ShortLinkDTO | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashLoading, setTrashLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ShortLinkDTO | null>(null);
  const [forceDeleteTarget, setForceDeleteTarget] = useState<ShortLinkDTO | null>(null);

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const refreshActive = useCallback(async () => {
    setLoading(true);
    const res = await listShortLinksAction({ trash: false, status: "all" });
    setLoading(false);
    if (res.success) {
      setItems(res.data.items);
      setTrashCount(res.data.trashCount);
    }
  }, []);

  const refreshTrash = useCallback(async () => {
    setTrashLoading(true);
    const res = await listShortLinksAction({ trash: true, status: "all" });
    setTrashLoading(false);
    if (res.success) {
      setTrashItems(res.data.items);
      setTrashCount(res.data.trashCount);
    }
  }, []);

  useEffect(() => {
    if (trashOpen) {
      const t = setTimeout(() => {
        void refreshTrash();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [trashOpen, refreshTrash]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (colFilterName.trim()) count++;
    if (colFilterClicks.trim()) count++;
    if (colFilterCreator.trim()) count++;
    if (colFilterStatus !== "all") count++;
    if (colFilterDate.trim()) count++;
    return count;
  }, [colFilterName, colFilterClicks, colFilterCreator, colFilterStatus, colFilterDate]);

  const resetFilters = () => {
    setSearch("");
    setColFilterName("");
    setColFilterClicks("");
    setColFilterCreator("");
    setColFilterStatus("all");
    setColFilterDate("");
    setPage(1);
  };

  const processedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fn = colFilterName.trim().toLowerCase();
    const fc = colFilterClicks.trim();
    const fcr = colFilterCreator.trim().toLowerCase();
    const fd = colFilterDate.trim().toLowerCase();

    const filtered = items.filter((item) => {
      if (q) {
        const hay = `${item.name} ${item.slug} ${item.shortUrl} ${item.redirectLink}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fn) {
        const hay = `${item.name} ${item.slug} ${item.shortUrl}`.toLowerCase();
        if (!hay.includes(fn)) return false;
      }
      if (fc && !String(item.clicks).includes(fc)) return false;
      if (fcr && !(item.createdByName ?? "").toLowerCase().includes(fcr)) return false;
      if (colFilterStatus === "active" && !item.isActive) return false;
      if (colFilterStatus === "inactive" && item.isActive) return false;
      if (fd && !formatDateTime(item.createdAt).toLowerCase().includes(fd)) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "clicks") cmp = a.clicks - b.clicks;
      else if (sortKey === "isActive") cmp = Number(a.isActive) - Number(b.isActive);
      else if (sortKey === "createdAt") cmp = a.createdAt.localeCompare(b.createdAt);
      else if (sortKey === "createdByName")
        cmp = (a.createdByName ?? "").localeCompare(b.createdByName ?? "");
      else cmp = a.name.localeCompare(b.name);
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [
    items,
    search,
    colFilterName,
    colFilterClicks,
    colFilterCreator,
    colFilterStatus,
    colFilterDate,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(processedItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = processedItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "createdAt" || key === "clicks" ? "desc" : "asc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown size={12} style={{ opacity: 0.45 }} />;
    return sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  };

  const handleCopy = async (link: ShortLinkDTO) => {
    try {
      await navigator.clipboard.writeText(link.shortUrl);
      setCopiedId(link.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === link.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleToggle = async (link: ShortLinkDTO, nextActive: boolean) => {
    if (!canManage || togglingId === link.id) return;
    setTogglingId(link.id);
    const res = await toggleShortLinkActiveAction(link.id, nextActive);
    setTogglingId(null);
    if (res.success) {
      setItems((prev) => prev.map((it) => (it.id === link.id ? res.data : it)));
      if (detailLink?.id === link.id) setDetailLink(res.data);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    const res = await deleteShortLinkAction(deleteTarget.id);
    setActionBusy(false);
    const deletedId = deleteTarget.id;
    setDeleteTarget(null);
    if (detailLink?.id === deletedId) setDetailLink(null);
    if (res.success) {
      await refreshActive();
    }
  };

  const handleRestore = async (link: ShortLinkDTO) => {
    const res = await restoreShortLinkAction(link.id);
    if (res.success) {
      await Promise.all([refreshTrash(), refreshActive()]);
    }
  };

  const handleForceDelete = async () => {
    if (!forceDeleteTarget) return;
    setActionBusy(true);
    const res = await forceDeleteShortLinkAction(forceDeleteTarget.id);
    setActionBusy(false);
    setForceDeleteTarget(null);
    if (res.success) {
      await refreshTrash();
    }
  };

  return (
    <Box p={{ initial: "3", sm: "5" }} style={{ width: "100%", maxWidth: "100%" }}>
      {/* Single Elevated Card Matching Reference */}
      <Box
        style={{
          backgroundColor: "var(--color-surface)",
          border: "1px solid var(--gray-a4)",
          borderRadius: "14px",
          boxShadow: "0 1px 3px rgba(0, 0, 0, 0.04)",
          overflow: "hidden",
        }}
      >
        {/* Card Header Bar */}
        <Flex
          align="center"
          justify="between"
          wrap="wrap"
          gap="3"
          px="4"
          py="3"
          style={{ borderBottom: "1px solid var(--gray-a3)" }}
        >
          <Flex align="center" gap="2" style={{ minWidth: 0 }}>
            <Box display={{ initial: "block", md: "none" }}>
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={openMobileSidebar}
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </IconButton>
            </Box>
            <span
              aria-hidden="true"
              style={{
                width: "6px",
                height: "20px",
                borderRadius: "9999px",
                backgroundColor: "var(--jade-9)",
                flexShrink: 0,
              }}
            />
            <Heading as="h1" size="4" weight="medium">
              Short Link
            </Heading>
          </Flex>

          <Flex align="center" gap="2" wrap="wrap">
            {(activeFilterCount > 0 || search.trim()) && (
              <Button
                variant="ghost"
                color="jade"
                size="2"
                onClick={resetFilters}
                style={{ cursor: "pointer" }}
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </Button>
            )}

            <TextField.Root
              placeholder="Search name or slug..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              size="2"
              style={{ width: "220px" }}
            >
              <TextField.Slot>
                <Search size={14} />
              </TextField.Slot>
            </TextField.Root>

            {/* Filter Row Toggle */}
            <Box style={{ position: "relative" }}>
              <IconButton
                variant={showFilters || activeFilterCount > 0 ? "soft" : "outline"}
                color={showFilters || activeFilterCount > 0 ? "jade" : "gray"}
                size="2"
                onClick={() => setShowFilters((p) => !p)}
                title="Toggle column filters"
                aria-label="Toggle column filters"
                style={{ cursor: "pointer", width: "32px", height: "32px" }}
              >
                <Filter size={15} />
              </IconButton>
              {activeFilterCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: "-6px",
                    right: "-6px",
                    minWidth: "16px",
                    height: "16px",
                    padding: "0 4px",
                    borderRadius: "9999px",
                    backgroundColor: "var(--jade-9)",
                    color: "#ffffff",
                    fontSize: "10px",
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1,
                    border: "2px solid var(--color-surface)",
                    boxSizing: "content-box",
                  }}
                >
                  {activeFilterCount}
                </span>
              )}
            </Box>

            {/* Column Visibility Popover */}
            <Popover.Root>
              <Popover.Trigger>
                <IconButton
                  variant="outline"
                  color="gray"
                  size="2"
                  title="Choose visible columns"
                  aria-label="Choose visible columns"
                  style={{ cursor: "pointer", width: "32px", height: "32px" }}
                >
                  <Columns3 size={15} />
                </IconButton>
              </Popover.Trigger>
              <Popover.Content align="end" width="210px">
                <Flex direction="column" gap="2">
                  <Flex align="center" gap="2" style={{ opacity: 0.55 }}>
                    <Checkbox checked disabled />
                    <Text size="2">Name &amp; Link</Text>
                  </Flex>
                  {COLUMN_OPTIONS.map((col) => (
                    <Flex
                      key={col.key}
                      asChild
                      align="center"
                      gap="2"
                      style={{ cursor: "pointer" }}
                    >
                      <label>
                        <Checkbox
                          checked={visibleCols[col.key]}
                          onCheckedChange={(checked) =>
                            setVisibleCols((prev) => ({
                              ...prev,
                              [col.key]: Boolean(checked),
                            }))
                          }
                        />
                        <Text size="2">{col.label}</Text>
                      </label>
                    </Flex>
                  ))}
                  <Flex align="center" gap="2" style={{ opacity: 0.55 }}>
                    <Checkbox checked disabled />
                    <Text size="2">Actions</Text>
                  </Flex>
                </Flex>
              </Popover.Content>
            </Popover.Root>

            {/* Trash Modal Trigger */}
            <Box style={{ position: "relative" }}>
              <IconButton
                variant="outline"
                color="gray"
                size="2"
                onClick={() => setTrashOpen(true)}
                title="Open trash"
                aria-label="Open trash"
                style={{ cursor: "pointer", width: "32px", height: "32px" }}
              >
                <Trash2 size={15} />
              </IconButton>
              {trashCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: "-6px",
                    right: "-6px",
                    minWidth: "16px",
                    height: "16px",
                    padding: "0 4px",
                    borderRadius: "9999px",
                    backgroundColor: "var(--jade-9)",
                    color: "#ffffff",
                    fontSize: "10px",
                    fontWeight: 600,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1,
                    border: "2px solid var(--color-surface)",
                    boxSizing: "content-box",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {trashCount}
                </span>
              )}
            </Box>

            {canManage && (
              <Button
                color="jade"
                size="2"
                onClick={() => {
                  setEditingLink(null);
                  setModalOpen(true);
                }}
                style={{ cursor: "pointer" }}
              >
                <Plus size={15} />
                <span>Add</span>
              </Button>
            )}
          </Flex>
        </Flex>

        {/* Table Area */}
        <Box style={{ overflowX: "auto" }}>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                {visibleCols.no && (
                  <Table.ColumnHeaderCell style={{ width: "52px" }}>
                    No
                  </Table.ColumnHeaderCell>
                )}
                <Table.ColumnHeaderCell>
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      cursor: "pointer",
                      font: "inherit",
                      color: "inherit",
                    }}
                  >
                    <span>Name &amp; Link</span>
                    {renderSortIcon("name")}
                  </button>
                </Table.ColumnHeaderCell>
                {visibleCols.redirectLink && (
                  <Table.ColumnHeaderCell>Redirect Link</Table.ColumnHeaderCell>
                )}
                {visibleCols.clicks && (
                  <Table.ColumnHeaderCell style={{ width: "90px" }}>
                    <button
                      type="button"
                      onClick={() => toggleSort("clicks")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        cursor: "pointer",
                        font: "inherit",
                        color: "inherit",
                      }}
                    >
                      <span>Clicks</span>
                      {renderSortIcon("clicks")}
                    </button>
                  </Table.ColumnHeaderCell>
                )}
                {visibleCols.createdByName && (
                  <Table.ColumnHeaderCell>
                    <button
                      type="button"
                      onClick={() => toggleSort("createdByName")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        cursor: "pointer",
                        font: "inherit",
                        color: "inherit",
                      }}
                    >
                      <span>Created By</span>
                      {renderSortIcon("createdByName")}
                    </button>
                  </Table.ColumnHeaderCell>
                )}
                {visibleCols.isActive && (
                  <Table.ColumnHeaderCell style={{ width: "130px" }}>
                    <button
                      type="button"
                      onClick={() => toggleSort("isActive")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        cursor: "pointer",
                        font: "inherit",
                        color: "inherit",
                      }}
                    >
                      <span>Status</span>
                      {renderSortIcon("isActive")}
                    </button>
                  </Table.ColumnHeaderCell>
                )}
                {visibleCols.createdAt && (
                  <Table.ColumnHeaderCell style={{ width: "160px" }}>
                    <button
                      type="button"
                      onClick={() => toggleSort("createdAt")}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        border: "none",
                        background: "transparent",
                        padding: 0,
                        cursor: "pointer",
                        font: "inherit",
                        color: "inherit",
                      }}
                    >
                      <span>Created</span>
                      {renderSortIcon("createdAt")}
                    </button>
                  </Table.ColumnHeaderCell>
                )}
                <Table.ColumnHeaderCell align="right" style={{ width: "130px" }}>
                  Actions
                </Table.ColumnHeaderCell>
              </Table.Row>

              {/* Inline Column Filter Row */}
              {showFilters && (
                <Table.Row style={{ backgroundColor: "var(--gray-a2)" }}>
                  {visibleCols.no && <Table.Cell />}
                  <Table.Cell>
                    <TextField.Root
                      size="1"
                      placeholder="Filter"
                      value={colFilterName}
                      onChange={(e) => {
                        setColFilterName(e.target.value);
                        setPage(1);
                      }}
                    />
                  </Table.Cell>
                  {visibleCols.redirectLink && <Table.Cell />}
                  {visibleCols.clicks && (
                    <Table.Cell>
                      <TextField.Root
                        size="1"
                        placeholder="Filter"
                        value={colFilterClicks}
                        onChange={(e) => {
                          setColFilterClicks(e.target.value);
                          setPage(1);
                        }}
                      />
                    </Table.Cell>
                  )}
                  {visibleCols.createdByName && (
                    <Table.Cell>
                      <TextField.Root
                        size="1"
                        placeholder="Filter"
                        value={colFilterCreator}
                        onChange={(e) => {
                          setColFilterCreator(e.target.value);
                          setPage(1);
                        }}
                      />
                    </Table.Cell>
                  )}
                  {visibleCols.isActive && (
                    <Table.Cell>
                      <Select.Root
                        size="1"
                        value={colFilterStatus}
                        onValueChange={(v) => {
                          setColFilterStatus(v as "all" | "active" | "inactive");
                          setPage(1);
                        }}
                      >
                        <Select.Trigger style={{ width: "100%" }} />
                        <Select.Content>
                          <Select.Item value="all">All</Select.Item>
                          <Select.Item value="active">Active</Select.Item>
                          <Select.Item value="inactive">Inactive</Select.Item>
                        </Select.Content>
                      </Select.Root>
                    </Table.Cell>
                  )}
                  {visibleCols.createdAt && (
                    <Table.Cell>
                      <TextField.Root
                        size="1"
                        placeholder="Filter"
                        value={colFilterDate}
                        onChange={(e) => {
                          setColFilterDate(e.target.value);
                          setPage(1);
                        }}
                      />
                    </Table.Cell>
                  )}
                  <Table.Cell />
                </Table.Row>
              )}
            </Table.Header>

            <Table.Body>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <Table.Row key={`sk-${i}`}>
                    {visibleCols.no && (
                      <Table.Cell>
                        <div className="h-4 w-5 rounded bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    <Table.Cell>
                      <div className="flex flex-col gap-1.5">
                        <div className="h-3.5 w-36 rounded bg-gray-200/80 animate-pulse" />
                        <div className="h-3 w-48 rounded bg-gray-100 animate-pulse" />
                      </div>
                    </Table.Cell>
                    {visibleCols.redirectLink && (
                      <Table.Cell>
                        <div className="h-3.5 w-44 rounded bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    {visibleCols.clicks && (
                      <Table.Cell>
                        <div className="h-4 w-8 rounded bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    {visibleCols.createdByName && (
                      <Table.Cell>
                        <div className="h-3.5 w-24 rounded bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    {visibleCols.isActive && (
                      <Table.Cell onClick={(e) => e.stopPropagation()}>
                        <div className="h-5 w-16 rounded-full bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    {visibleCols.createdAt && (
                      <Table.Cell>
                        <div className="h-3.5 w-28 rounded bg-gray-200/80 animate-pulse" />
                      </Table.Cell>
                    )}
                    <Table.Cell
                      align="right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex justify-end gap-1.5">
                        <div className="h-7 w-7 rounded bg-gray-200/80 animate-pulse" />
                        <div className="h-7 w-7 rounded bg-gray-200/80 animate-pulse" />
                        <div className="h-7 w-7 rounded bg-gray-200/80 animate-pulse" />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))
              ) : pageItems.length === 0 ? (
                <Table.Row>
                  <Table.Cell colSpan={8}>
                    <Flex
                      direction="column"
                      align="center"
                      justify="center"
                      gap="2"
                      py="9"
                      style={{ textAlign: "center" }}
                    >
                      <Link2 size={28} style={{ color: "var(--gray-7)" }} />
                      <Text size="3" weight="medium">
                        No Short Links yet
                      </Text>
                      <Text size="2" color="gray">
                        {activeFilterCount > 0 || search.trim()
                          ? "Try adjusting your search or column filters."
                          : "Create your first short link to share."}
                      </Text>
                      {canManage && !(activeFilterCount > 0 || search.trim()) && (
                        <Button
                          color="jade"
                          mt="2"
                          onClick={() => {
                            setEditingLink(null);
                            setModalOpen(true);
                          }}
                          style={{ cursor: "pointer" }}
                        >
                          <Plus size={15} />
                          <span>Add Short Link</span>
                        </Button>
                      )}
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ) : (
                pageItems.map((link, idx) => (
                  <Table.Row
                    key={link.id}
                    align="center"
                    onClick={() => setDetailLink(link)}
                    style={{ cursor: "pointer" }}
                  >
                    {visibleCols.no && (
                      <Table.Cell>
                        <Text
                          size="2"
                          color="gray"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {(safePage - 1) * pageSize + idx + 1}
                        </Text>
                      </Table.Cell>
                    )}

                    <Table.Cell>
                      <Flex direction="column" gap="0">
                        <button
                          type="button"
                          onClick={() => setDetailLink(link)}
                          style={{
                            border: "none",
                            background: "transparent",
                            padding: 0,
                            textAlign: "left",
                            cursor: "pointer",
                            color: "var(--jade-11)",
                            fontWeight: 500,
                            fontSize: "13.5px",
                          }}
                        >
                          {link.name}
                        </button>
                        <Text
                          size="1"
                          color="gray"
                          style={{ fontFamily: "ui-monospace, monospace" }}
                        >
                          {shortDisplayHost(link.shortUrl)}
                        </Text>
                      </Flex>
                    </Table.Cell>

                    {visibleCols.redirectLink && (
                      <Table.Cell>
                        <Text
                          size="2"
                          color="gray"
                          truncate
                          style={{ maxWidth: "220px", display: "block" }}
                          title={link.redirectLink}
                        >
                          {link.redirectLink}
                        </Text>
                      </Table.Cell>
                    )}

                    {visibleCols.clicks && (
                      <Table.Cell>
                        <Text
                          size="2"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {link.clicks.toLocaleString()}
                        </Text>
                      </Table.Cell>
                    )}

                    {visibleCols.createdByName && (
                      <Table.Cell>
                        <Text size="2" color="gray">
                          {link.createdByName ?? "—"}
                        </Text>
                      </Table.Cell>
                    )}

                    {visibleCols.isActive && (
                      <Table.Cell onClick={(e) => e.stopPropagation()}>
                        {canManage ? (
                          <Flex align="center" gap="2">
                            <Switch
                              checked={link.isActive}
                              disabled={togglingId === link.id}
                              onCheckedChange={(checked) =>
                                void handleToggle(link, checked)
                              }
                              color="jade"
                              style={{ cursor: "pointer" }}
                            />
                            <Text size="2" color={link.isActive ? undefined : "gray"}>
                              {link.isActive ? "Active" : "Inactive"}
                            </Text>
                          </Flex>
                        ) : (
                          <Badge
                            color={link.isActive ? "jade" : "gray"}
                            variant="soft"
                          >
                            {link.isActive ? "Active" : "Inactive"}
                          </Badge>
                        )}
                      </Table.Cell>
                    )}

                    {visibleCols.createdAt && (
                      <Table.Cell>
                        <Text
                          size="2"
                          color="gray"
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatDateTime(link.createdAt)}
                        </Text>
                      </Table.Cell>
                    )}

                    <Table.Cell
                      align="right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Flex align="center" justify="end" gap="1">
                        <IconButton
                          size="1"
                          variant="outline"
                          color={copiedId === link.id ? "jade" : "gray"}
                          onClick={() => void handleCopy(link)}
                          title="Copy short URL"
                          aria-label="Copy short URL"
                          style={{ cursor: "pointer", width: "28px", height: "28px" }}
                        >
                          {copiedId === link.id ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                        </IconButton>
                        {canManage && (
                          <IconButton
                            size="1"
                            variant="outline"
                            color="gray"
                            onClick={() => {
                              setEditingLink(link);
                              setModalOpen(true);
                            }}
                            title="Edit short link"
                            aria-label="Edit short link"
                            style={{ cursor: "pointer", width: "28px", height: "28px" }}
                          >
                            <Pencil size={13} />
                          </IconButton>
                        )}
                        {canDelete && (
                          <IconButton
                            size="1"
                            variant="outline"
                            color="red"
                            onClick={() => setDeleteTarget(link)}
                            title="Move to trash"
                            aria-label="Move to trash"
                            style={{ cursor: "pointer", width: "28px", height: "28px" }}
                          >
                            <Trash2 size={13} />
                          </IconButton>
                        )}
                      </Flex>
                    </Table.Cell>
                  </Table.Row>
                ))
              )}
            </Table.Body>
          </Table.Root>
        </Box>

        {/* Footer Pagination Bar */}
        <Flex
          align="center"
          justify="between"
          wrap="wrap"
          gap="3"
          px="4"
          py="3"
          style={{ borderTop: "1px solid var(--gray-a3)" }}
        >
          <Text size="2" color="gray" style={{ fontVariantNumeric: "tabular-nums" }}>
            {loading
              ? "Loading data..."
              : `Showing ${processedItems.length} of ${items.length} links`}
          </Text>

          <Flex align="center" gap="3" wrap="wrap">
            <Flex align="center" gap="2">
              <Text size="2" color="gray">
                Rows per page
              </Text>
              <Select.Root
                size="2"
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <Select.Trigger style={{ width: "68px" }} />
                <Select.Content>
                  <Select.Item value="10">10</Select.Item>
                  <Select.Item value="25">25</Select.Item>
                  <Select.Item value="50">50</Select.Item>
                </Select.Content>
              </Select.Root>
            </Flex>

            <Flex align="center" gap="1">
              <Button
                variant="outline"
                color="gray"
                size="2"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ cursor: safePage <= 1 ? "not-allowed" : "pointer" }}
              >
                Previous
              </Button>
              <Button
                variant="solid"
                color="jade"
                size="2"
                style={{ minWidth: "34px", fontVariantNumeric: "tabular-nums" }}
              >
                {safePage}
              </Button>
              <Button
                variant="outline"
                color="gray"
                size="2"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                style={{
                  cursor: safePage >= totalPages ? "not-allowed" : "pointer",
                }}
              >
                Next
              </Button>
            </Flex>
          </Flex>
        </Flex>
      </Box>

      {/* Add / Edit Modal */}
      <ShortLinkModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingLink={editingLink}
        onSaved={() => {
          void refreshActive();
        }}
      />

      {/* Detail Modal */}
      <AppDialog
        open={Boolean(detailLink)}
        onOpenChange={(open) => {
          if (!open) setDetailLink(null);
        }}
        title="Short Link Details"
        maxWidth="480px"
        footer={
          detailLink ? (
            <Flex
              align="center"
              justify="between"
              style={{ width: "100%" }}
              gap="2"
            >
              <Button asChild variant="outline" color="gray" size="2">
                <a href={`/api/short-links/${detailLink.id}/qr`}>
                  <QrCode size={14} />
                  <span>Download QR Code</span>
                </a>
              </Button>
              <Flex align="center" gap="2">
                {canDelete && (
                  <Button
                    variant="soft"
                    color="red"
                    size="2"
                    onClick={() => setDeleteTarget(detailLink)}
                    style={{ cursor: "pointer" }}
                  >
                    Delete
                  </Button>
                )}
                {canManage && (
                  <Button
                    color="jade"
                    size="2"
                    onClick={() => {
                      const target = detailLink;
                      setDetailLink(null);
                      setEditingLink(target);
                      setModalOpen(true);
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    Edit
                  </Button>
                )}
              </Flex>
            </Flex>
          ) : null
        }
      >
        {detailLink && (
          <Flex direction="column" gap="3">
            {/* Soft Green URL Box + Copy */}
            <Flex
              align="center"
              justify="between"
              gap="2"
              px="3"
              py="2"
              style={{
                borderRadius: "10px",
                backgroundColor: "var(--jade-a3)",
                border: "1px solid var(--jade-a4)",
              }}
            >
              <Text
                size="2"
                weight="medium"
                style={{
                  color: "var(--jade-12)",
                  fontFamily: "ui-monospace, monospace",
                  wordBreak: "break-all",
                }}
              >
                {detailLink.shortUrl}
              </Text>
              <Button
                variant="outline"
                color="gray"
                size="1"
                onClick={() => void handleCopy(detailLink)}
                style={{ cursor: "pointer", flexShrink: 0, backgroundColor: "var(--color-surface)" }}
              >
                {copiedId === detailLink.id ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedId === detailLink.id ? "Copied" : "Copy"}</span>
              </Button>
            </Flex>

            {/* 2-Column Metadata Grid */}
            <Box
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
              }}
            >
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Name
                </Text>
                <Text size="2" weight="medium">
                  {detailLink.name}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Status
                </Text>
                <Text size="2" weight="medium">
                  {detailLink.isActive ? "Active" : "Inactive"}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Total Clicks
                </Text>
                <Text size="2" weight="medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {detailLink.clicks.toLocaleString()}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Created By
                </Text>
                <Text size="2" weight="medium">
                  {detailLink.createdByName ?? "—"}
                </Text>
              </Flex>
              <Flex direction="column" gap="1" style={{ gridColumn: "span 2" }}>
                <Text size="1" color="gray">
                  Created At
                </Text>
                <Text size="2" weight="medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatDateTime(detailLink.createdAt)}
                </Text>
              </Flex>
              <Flex direction="column" gap="1" style={{ gridColumn: "span 2" }}>
                <Text size="1" color="gray">
                  Redirect Link
                </Text>
                <Text
                  size="2"
                  style={{ wordBreak: "break-all", color: "var(--gray-12)" }}
                >
                  {detailLink.redirectLink}
                </Text>
              </Flex>
            </Box>
          </Flex>
        )}
      </AppDialog>

      {/* Trash Modal */}
      <AppDialog
        open={trashOpen}
        onOpenChange={setTrashOpen}
        title="Trash"
        maxWidth="760px"
        footer={
          <Flex align="center" justify="between" style={{ width: "100%" }}>
            <Text size="1" color="gray">
              Total {trashItems.length} item{trashItems.length === 1 ? "" : "s"}
            </Text>
            <Button
              variant="outline"
              color="gray"
              size="2"
              onClick={() => setTrashOpen(false)}
              style={{ cursor: "pointer" }}
            >
              Close
            </Button>
          </Flex>
        }
      >
        <Box style={{ overflowX: "auto" }}>
          <Table.Root>
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell style={{ width: "48px" }}>
                  No
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Name &amp; Link</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Created By</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell>Deleted</Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell align="right">Actions</Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {trashLoading ? (
                <Table.Row>
                  <Table.Cell colSpan={5}>
                    <Text size="2" color="gray" align="center" as="div" style={{ padding: "20px" }}>
                      Loading trash...
                    </Text>
                  </Table.Cell>
                </Table.Row>
              ) : trashItems.length === 0 ? (
                <Table.Row>
                  <Table.Cell colSpan={5}>
                    <Text size="2" color="gray" align="center" as="div" style={{ padding: "20px" }}>
                      Trash is empty.
                    </Text>
                  </Table.Cell>
                </Table.Row>
              ) : (
                trashItems.map((link, idx) => (
                  <Table.Row key={link.id} align="center">
                    <Table.Cell>
                      <Text size="2" color="gray">
                        {idx + 1}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Flex direction="column">
                        <Text size="2" weight="medium">
                          {link.name}
                        </Text>
                        <Text
                          size="1"
                          color="gray"
                          style={{ fontFamily: "ui-monospace, monospace" }}
                        >
                          {shortDisplayHost(link.shortUrl)}
                        </Text>
                      </Flex>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="2" color="gray">
                        {link.createdByName ?? "—"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text
                        size="2"
                        color="gray"
                        style={{
                          whiteSpace: "nowrap",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {formatDateTime(link.deletedAt)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell
                      align="right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canDelete && (
                        <Flex align="center" justify="end" gap="2">
                          <IconButton
                            size="1"
                            variant="outline"
                            color="jade"
                            onClick={() => void handleRestore(link)}
                            title="Restore short link"
                            aria-label="Restore short link"
                            style={{ cursor: "pointer", width: "28px", height: "28px" }}
                          >
                            <RotateCcw size={14} />
                          </IconButton>
                          <IconButton
                            size="1"
                            variant="outline"
                            color="red"
                            onClick={() => setForceDeleteTarget(link)}
                            title="Delete permanently"
                            aria-label="Delete permanently"
                            style={{ cursor: "pointer", width: "28px", height: "28px" }}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        </Flex>
                      )}
                    </Table.Cell>
                  </Table.Row>
                ))
              )}
            </Table.Body>
          </Table.Root>
        </Box>
      </AppDialog>

      {/* Soft Delete Confirm (with URL preview box) */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Short Link?"
        description={`${deleteTarget?.name ?? ""} will be moved to Trash. You can still restore it later.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        color="red"
        busy={actionBusy}
        onConfirm={() => void handleSoftDelete()}
      >
        {deleteTarget && (
          <Box
            px="3"
            py="2"
            style={{
              borderRadius: "8px",
              backgroundColor: "var(--gray-a2)",
              border: "1px solid var(--gray-a4)",
            }}
          >
            <Text
              size="2"
              color="gray"
              style={{ fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}
            >
              {deleteTarget.shortUrl}
            </Text>
          </Box>
        )}
      </ConfirmDialog>

      {/* Permanent Delete Confirm */}
      <ConfirmDialog
        open={Boolean(forceDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) setForceDeleteTarget(null);
        }}
        title="Delete Permanently?"
        description={`Permanently delete "${forceDeleteTarget?.name ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete Forever"
        cancelLabel="Cancel"
        color="red"
        busy={actionBusy}
        onConfirm={() => void handleForceDelete()}
      />
    </Box>
  );
}
