"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Flex,
  IconButton,
  Switch,
  Table,
  Text,
} from "@radix-ui/themes";
import {
  Check,
  Copy,
  Link2,
  Pencil,
  QrCode,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { DataTable } from "@/components/data-table/DataTable";
import type { DataTableColumn } from "@/components/data-table/types";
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

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ShortLinkDTO | null>(null);
  const [detailLink, setDetailLink] = useState<ShortLinkDTO | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashLoading, setTrashLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ShortLinkDTO | null>(null);
  const [forceDeleteTarget, setForceDeleteTarget] = useState<ShortLinkDTO | null>(
    null
  );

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

  const handleCopy = useCallback(async (link: ShortLinkDTO) => {
    try {
      await navigator.clipboard.writeText(link.shortUrl);
      setCopiedId(link.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === link.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  }, []);

  const handleToggle = useCallback(
    async (link: ShortLinkDTO, nextActive: boolean) => {
      if (!canManage || togglingId === link.id) return;
      setTogglingId(link.id);
      const res = await toggleShortLinkActiveAction(link.id, nextActive);
      setTogglingId(null);
      if (res.success) {
        setItems((prev) =>
          prev.map((it) => (it.id === link.id ? res.data : it))
        );
        setDetailLink((prev) => (prev?.id === link.id ? res.data : prev));
      }
    },
    [canManage, togglingId]
  );

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    const res = await deleteShortLinkAction(deleteTarget.id);
    setActionBusy(false);
    const deletedId = deleteTarget.id;
    setDeleteTarget(null);
    if (detailLink?.id === deletedId) setDetailLink(null);
    if (res.success) await refreshActive();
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
    if (res.success) await refreshTrash();
  };

  const columns = useMemo<DataTableColumn<ShortLinkDTO>[]>(
    () => [
      {
        id: "name",
        label: "Name & Link",
        locked: true,
        sortable: true,
        sortValue: (row) => row.name,
        filterType: "text",
        filterValue: (row) => `${row.name} ${row.slug} ${row.shortUrl}`,
        render: (link) => (
          <Flex direction="column" gap="0">
            <Text
              size="2"
              weight="medium"
              style={{ color: "var(--jade-11)" }}
            >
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
        ),
      },
      {
        id: "redirectLink",
        label: "Redirect Link",
        defaultVisible: false,
        filterType: "text",
        filterValue: (row) => row.redirectLink,
        render: (link) => (
          <Text
            size="2"
            color="gray"
            truncate
            style={{ maxWidth: "220px", display: "block" }}
            title={link.redirectLink}
          >
            {link.redirectLink}
          </Text>
        ),
      },
      {
        id: "clicks",
        label: "Clicks",
        width: "90px",
        sortable: true,
        sortValue: (row) => row.clicks,
        filterType: "text",
        filterValue: (row) => String(row.clicks),
        render: (link) => (
          <Text size="2" style={{ fontVariantNumeric: "tabular-nums" }}>
            {link.clicks.toLocaleString()}
          </Text>
        ),
      },
      {
        id: "createdByName",
        label: "Created By",
        sortable: true,
        sortValue: (row) => row.createdByName ?? "",
        filterType: "text",
        filterValue: (row) => row.createdByName ?? "",
        render: (link) => (
          <Text size="2" color="gray">
            {link.createdByName ?? "—"}
          </Text>
        ),
      },
      {
        id: "isActive",
        label: "Status",
        width: "130px",
        sortable: true,
        sortValue: (row) => row.isActive,
        filterType: "select",
        filterOptions: [
          { value: "active", label: "Active" },
          { value: "inactive", label: "Inactive" },
        ],
        filterValue: (row) => (row.isActive ? "active" : "inactive"),
        stopRowClick: true,
        render: (link) =>
          canManage ? (
            <Flex align="center" gap="2">
              <Switch
                checked={link.isActive}
                disabled={togglingId === link.id}
                onCheckedChange={(checked) => void handleToggle(link, checked)}
                color="jade"
                style={{ cursor: "pointer" }}
              />
              <Text size="2" color={link.isActive ? undefined : "gray"}>
                {link.isActive ? "Active" : "Inactive"}
              </Text>
            </Flex>
          ) : (
            <Badge color={link.isActive ? "jade" : "gray"} variant="soft">
              {link.isActive ? "Active" : "Inactive"}
            </Badge>
          ),
      },
      {
        id: "createdAt",
        label: "Created",
        width: "160px",
        sortable: true,
        sortValue: (row) => row.createdAt,
        filterType: "text",
        filterValue: (row) => formatDateTime(row.createdAt),
        render: (link) => (
          <Text
            size="2"
            color="gray"
            style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
          >
            {formatDateTime(link.createdAt)}
          </Text>
        ),
      },
      {
        id: "actions",
        label: "Actions",
        width: "120px",
        align: "right",
        locked: true,
        stopRowClick: true,
        render: (link) => (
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
              {copiedId === link.id ? <Check size={13} /> : <Copy size={13} />}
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
        ),
      },
    ],
    [canManage, canDelete, copiedId, togglingId, handleCopy, handleToggle]
  );

  return (
    <Box p={{ initial: "3", sm: "5" }} style={{ width: "100%", maxWidth: "100%" }}>
      <DataTable<ShortLinkDTO>
        title="Short Link"
        data={items}
        getRowKey={(row) => row.id}
        columns={columns}
        loading={loading}
        defaultSortColumnId="createdAt"
        defaultSortDirection="desc"
        searchPlaceholder="Search name or slug..."
        getSearchText={(row) =>
          `${row.name} ${row.slug} ${row.shortUrl} ${row.redirectLink}`
        }
        onRowClick={setDetailLink}
        onAdd={
          canManage
            ? () => {
                setEditingLink(null);
                setModalOpen(true);
              }
            : undefined
        }
        onTrashClick={() => setTrashOpen(true)}
        trashCount={trashCount}
        onOpenMobileMenu={openMobileSidebar}
        itemLabel="links"
        emptyState={{
          icon: <Link2 size={28} style={{ color: "var(--gray-7)" }} />,
          title: "No Short Links yet",
          description: "Create your first short link to share.",
          actionLabel: "Add Short Link",
        }}
      />

      {/* Add / Edit Modal */}
      <ShortLinkModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingLink={editingLink}
        onSaved={() => void refreshActive()}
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
            <Flex align="center" justify="between" style={{ width: "100%" }} gap="2">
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
                style={{
                  cursor: "pointer",
                  flexShrink: 0,
                  backgroundColor: "var(--color-surface)",
                }}
              >
                {copiedId === detailLink.id ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedId === detailLink.id ? "Copied" : "Copy"}</span>
              </Button>
            </Flex>

            <Box style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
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
                <Text size="2" style={{ wordBreak: "break-all" }}>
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
                    <Table.Cell align="right" onClick={(e) => e.stopPropagation()}>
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

      {/* Soft Delete Confirm */}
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
