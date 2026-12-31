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
  Download,
  FileUp,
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
  deleteShareFileAction,
  forceDeleteShareFileAction,
  listShareFilesAction,
  restoreShareFileAction,
  toggleShareFileActiveAction,
} from "../actions";
import type { ShareFileDTO } from "../types";
import { ShareFileModal } from "./ShareFileModal";

interface ShareFilesWorkspaceProps {
  initialItems: ShareFileDTO[];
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function shortDisplayHost(url: string): string {
  return url.replace(/^https?:\/\//i, "");
}

export function ShareFilesWorkspace({
  initialItems,
  initialTrashCount,
  canManage,
  canDelete,
}: ShareFilesWorkspaceProps) {
  const { openMobileSidebar } = useSidebar();

  const [items, setItems] = useState<ShareFileDTO[]>(initialItems);
  const [trashItems, setTrashItems] = useState<ShareFileDTO[]>([]);
  const [trashCount, setTrashCount] = useState(initialTrashCount);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<ShareFileDTO | null>(null);
  const [detailFile, setDetailFile] = useState<ShareFileDTO | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashLoading, setTrashLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ShareFileDTO | null>(null);
  const [forceDeleteTarget, setForceDeleteTarget] = useState<ShareFileDTO | null>(
    null
  );

  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const refreshActive = useCallback(async () => {
    setLoading(true);
    const res = await listShareFilesAction({ trash: false, status: "all" });
    setLoading(false);
    if (res.success) {
      setItems(res.data.items);
      setTrashCount(res.data.trashCount);
    }
  }, []);

  const refreshTrash = useCallback(async () => {
    setTrashLoading(true);
    const res = await listShareFilesAction({ trash: true, status: "all" });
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

  const handleCopy = useCallback(async (item: ShareFileDTO) => {
    try {
      await navigator.clipboard.writeText(item.shareUrl);
      setCopiedId(item.id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  }, []);

  const handleToggle = useCallback(
    async (item: ShareFileDTO, nextActive: boolean) => {
      if (!canManage || togglingId === item.id) return;
      setTogglingId(item.id);
      const res = await toggleShareFileActiveAction(item.id, nextActive);
      setTogglingId(null);
      if (res.success) {
        setItems((prev) =>
          prev.map((it) => (it.id === item.id ? res.data : it))
        );
        setDetailFile((prev) => (prev?.id === item.id ? res.data : prev));
      }
    },
    [canManage, togglingId]
  );

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    setActionBusy(true);
    const res = await deleteShareFileAction(deleteTarget.id);
    setActionBusy(false);
    const deletedId = deleteTarget.id;
    setDeleteTarget(null);
    if (detailFile?.id === deletedId) setDetailFile(null);
    if (res.success) await refreshActive();
  };

  const handleRestore = async (item: ShareFileDTO) => {
    const res = await restoreShareFileAction(item.id);
    if (res.success) {
      await Promise.all([refreshTrash(), refreshActive()]);
    }
  };

  const handleForceDelete = async () => {
    if (!forceDeleteTarget) return;
    setActionBusy(true);
    const res = await forceDeleteShareFileAction(forceDeleteTarget.id);
    setActionBusy(false);
    setForceDeleteTarget(null);
    if (res.success) await refreshTrash();
  };

  const columns = useMemo<DataTableColumn<ShareFileDTO>[]>(
    () => [
      {
        id: "name",
        label: "Name & Link",
        locked: true,
        sortable: true,
        sortValue: (row) => row.name,
        filterType: "text",
        filterValue: (row) => `${row.name} ${row.slug} ${row.shareUrl}`,
        render: (item) => (
          <Flex direction="column" gap="0">
            <Text size="2" weight="medium" style={{ color: "var(--jade-11)" }}>
              {item.name}
            </Text>
            <Text
              size="1"
              color="gray"
              style={{ fontFamily: "ui-monospace, monospace" }}
            >
              {shortDisplayHost(item.shareUrl)}
            </Text>
          </Flex>
        ),
      },
      {
        id: "fileName",
        label: "File",
        defaultVisible: false,
        filterType: "text",
        filterValue: (row) => row.fileName,
        render: (item) => (
          <Text
            size="2"
            color="gray"
            truncate
            style={{ maxWidth: "200px", display: "block" }}
            title={item.fileName}
          >
            {item.fileName} ({formatBytes(item.size)})
          </Text>
        ),
      },
      {
        id: "downloads",
        label: "Downloads",
        width: "110px",
        sortable: true,
        sortValue: (row) => row.downloads,
        filterType: "text",
        filterValue: (row) => String(row.downloads),
        render: (item) => (
          <Text size="2" style={{ fontVariantNumeric: "tabular-nums" }}>
            {item.downloads.toLocaleString()}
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
        render: (item) => (
          <Text size="2" color="gray">
            {item.createdByName ?? "—"}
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
        render: (item) =>
          canManage ? (
            <Flex align="center" gap="2">
              <Switch
                checked={item.isActive}
                disabled={togglingId === item.id}
                onCheckedChange={(checked) => void handleToggle(item, checked)}
                color="jade"
                style={{ cursor: "pointer" }}
              />
              <Text size="2" color={item.isActive ? undefined : "gray"}>
                {item.isActive ? "Active" : "Inactive"}
              </Text>
            </Flex>
          ) : (
            <Badge color={item.isActive ? "jade" : "gray"} variant="soft">
              {item.isActive ? "Active" : "Inactive"}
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
        render: (item) => (
          <Text
            size="2"
            color="gray"
            style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
          >
            {formatDateTime(item.createdAt)}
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
        render: (item) => (
          <Flex align="center" justify="end" gap="1">
            <IconButton
              size="1"
              variant="outline"
              color={copiedId === item.id ? "jade" : "gray"}
              onClick={() => void handleCopy(item)}
              title="Copy share URL"
              aria-label="Copy share URL"
              style={{ cursor: "pointer", width: "28px", height: "28px" }}
            >
              {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
            </IconButton>
            {canManage && (
              <IconButton
                size="1"
                variant="outline"
                color="gray"
                onClick={() => {
                  setEditingFile(item);
                  setModalOpen(true);
                }}
                title="Edit shared file"
                aria-label="Edit shared file"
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
                onClick={() => setDeleteTarget(item)}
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
      <DataTable<ShareFileDTO>
        title="Share File"
        data={items}
        getRowKey={(row) => row.id}
        columns={columns}
        loading={loading}
        defaultSortColumnId="createdAt"
        defaultSortDirection="desc"
        searchPlaceholder="Search name or slug..."
        getSearchText={(row) =>
          `${row.name} ${row.slug} ${row.fileName} ${row.shareUrl}`
        }
        onRowClick={setDetailFile}
        onAdd={
          canManage
            ? () => {
                setEditingFile(null);
                setModalOpen(true);
              }
            : undefined
        }
        onTrashClick={() => setTrashOpen(true)}
        trashCount={trashCount}
        onOpenMobileMenu={openMobileSidebar}
        itemLabel="files"
        emptyState={{
          icon: <FileUp size={28} style={{ color: "var(--gray-7)" }} />,
          title: "No Shared Files yet",
          description: "Upload your first file to share via /f/<slug>.",
          actionLabel: "Upload File",
        }}
      />

      <ShareFileModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingFile={editingFile}
        onSaved={() => void refreshActive()}
      />

      {/* Detail Modal */}
      <AppDialog
        open={Boolean(detailFile)}
        onOpenChange={(open) => {
          if (!open) setDetailFile(null);
        }}
        title="Shared File Details"
        maxWidth="480px"
        footer={
          detailFile ? (
            <Flex align="center" justify="between" style={{ width: "100%" }} gap="2">
              <Flex gap="2">
                <Button asChild variant="outline" color="gray" size="2">
                  <a href={`/api/share-files/${detailFile.id}/qr`}>
                    <QrCode size={14} />
                    <span>QR</span>
                  </a>
                </Button>
                <Button asChild variant="outline" color="gray" size="2">
                  <a href={`/f/${detailFile.slug}`} target="_blank" rel="noopener noreferrer">
                    <Download size={14} />
                    <span>Open</span>
                  </a>
                </Button>
              </Flex>
              <Flex align="center" gap="2">
                {canDelete && (
                  <Button
                    variant="soft"
                    color="red"
                    size="2"
                    onClick={() => setDeleteTarget(detailFile)}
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
                      const target = detailFile;
                      setDetailFile(null);
                      setEditingFile(target);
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
        {detailFile && (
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
                {detailFile.shareUrl}
              </Text>
              <Button
                variant="outline"
                color="gray"
                size="1"
                onClick={() => void handleCopy(detailFile)}
                style={{
                  cursor: "pointer",
                  flexShrink: 0,
                  backgroundColor: "var(--color-surface)",
                }}
              >
                {copiedId === detailFile.id ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedId === detailFile.id ? "Copied" : "Copy"}</span>
              </Button>
            </Flex>

            <Box style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Name
                </Text>
                <Text size="2" weight="medium">
                  {detailFile.name}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Status
                </Text>
                <Text size="2" weight="medium">
                  {detailFile.isActive ? "Active" : "Inactive"}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Downloads
                </Text>
                <Text size="2" weight="medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {detailFile.downloads.toLocaleString()}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  File Size
                </Text>
                <Text size="2" weight="medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatBytes(detailFile.size)}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Created By
                </Text>
                <Text size="2" weight="medium">
                  {detailFile.createdByName ?? "—"}
                </Text>
              </Flex>
              <Flex direction="column" gap="1">
                <Text size="1" color="gray">
                  Created At
                </Text>
                <Text size="2" weight="medium" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatDateTime(detailFile.createdAt)}
                </Text>
              </Flex>
              <Flex direction="column" gap="1" style={{ gridColumn: "span 2" }}>
                <Text size="1" color="gray">
                  Original Filename
                </Text>
                <Text size="2" style={{ wordBreak: "break-all" }}>
                  {detailFile.fileName}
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
                trashItems.map((item, idx) => (
                  <Table.Row key={item.id} align="center">
                    <Table.Cell>
                      <Text size="2" color="gray">
                        {idx + 1}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Flex direction="column">
                        <Text size="2" weight="medium">
                          {item.name}
                        </Text>
                        <Text
                          size="1"
                          color="gray"
                          style={{ fontFamily: "ui-monospace, monospace" }}
                        >
                          {shortDisplayHost(item.shareUrl)}
                        </Text>
                      </Flex>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="2" color="gray">
                        {item.createdByName ?? "—"}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text
                        size="2"
                        color="gray"
                        style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
                      >
                        {formatDateTime(item.deletedAt)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell align="right" onClick={(e) => e.stopPropagation()}>
                      {canDelete && (
                        <Flex align="center" justify="end" gap="2">
                          <IconButton
                            size="1"
                            variant="outline"
                            color="jade"
                            onClick={() => void handleRestore(item)}
                            title="Restore file"
                            aria-label="Restore file"
                            style={{ cursor: "pointer", width: "28px", height: "28px" }}
                          >
                            <RotateCcw size={14} />
                          </IconButton>
                          <IconButton
                            size="1"
                            variant="outline"
                            color="red"
                            onClick={() => setForceDeleteTarget(item)}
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Shared File?"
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
              {deleteTarget.shareUrl}
            </Text>
          </Box>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(forceDeleteTarget)}
        onOpenChange={(open) => {
          if (!open) setForceDeleteTarget(null);
        }}
        title="Delete Permanently?"
        description={`Permanently delete "${forceDeleteTarget?.name ?? ""}" and its stored file? This cannot be undone.`}
        confirmLabel="Delete Forever"
        cancelLabel="Cancel"
        color="red"
        busy={actionBusy}
        onConfirm={() => void handleForceDelete()}
      />
    </Box>
  );
}
