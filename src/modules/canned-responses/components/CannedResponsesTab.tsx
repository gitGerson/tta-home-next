"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  TextField,
  Button,
  Table,
  Badge,
  Callout,
  Select,
  IconButton,
  Switch,
  Tooltip,
} from "@radix-ui/themes";
import {
  Search,
  RotateCw,
  Edit2,
  Trash2,
  Plus,
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareCode,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  listCannedResponsesAction,
  toggleCannedResponseActiveAction,
  deleteCannedResponseAction,
} from "../actions";
import { CannedResponseModal } from "./CannedResponseModal";
import type { CannedResponseDTO } from "../types";
import { realtimeClient } from "@/realtime/client";

export function CannedResponsesTab() {
  const [responses, setResponses] = useState<CannedResponseDTO[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modal create/edit state
  const [selectedItem, setSelectedItem] = useState<CannedResponseDTO | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Delete confirm dialog
  const [itemToDelete, setItemToDelete] = useState<CannedResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchResponses = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await listCannedResponsesAction({
        search: search.trim() || undefined,
        category: categoryFilter === "ALL" ? undefined : categoryFilter,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setResponses(res.data.data);
        setTotalPages(res.data.totalPages);
        setTotalCount(res.data.total);
      } else {
        showFeedback(res.message || "Failed to load template responses.", "error");
      }
    } catch {
      showFeedback("A network error occurred.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [search, categoryFilter, page]);

  // Initial and debounced search fetch
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchResponses();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchResponses]);

  // Subscribe to realtime WebSocket events for live sync
  useEffect(() => {
    const unsubState = realtimeClient.onStateChange((state) => {
      setIsWsConnected(state === "CONNECTED");
    });

    const unsubEvents = realtimeClient.subscribe<{ id: string; shortcut?: string }>(
      "canned_responses:list",
      (event) => {
        if (event.type === "canned_response.created" && event.payload) {
          const item = event.payload as unknown as CannedResponseDTO;
          setResponses((prev) => {
            if (prev.some((r) => r.id === item.id)) return prev;
            const matchesCat = categoryFilter === "ALL" || item.category === categoryFilter;
            const matchesSearch =
              !search.trim() ||
              item.shortcut.toLowerCase().includes(search.toLowerCase()) ||
              item.title.toLowerCase().includes(search.toLowerCase());
            if (matchesCat && matchesSearch) {
              return [item, ...prev].slice(0, 15);
            }
            return prev;
          });
          setTotalCount((c) => c + 1);
        } else if (event.type === "canned_response.updated" && event.payload) {
          const item = event.payload as unknown as CannedResponseDTO;
          setResponses((prev) =>
            prev.map((r) => (r.id === item.id ? item : r))
          );
        } else if (event.type === "canned_response.deleted" && event.payload) {
          const { id } = event.payload;
          setResponses((prev) => prev.filter((r) => r.id !== id));
          setTotalCount((c) => Math.max(0, c - 1));
        }
      }
    );

    return () => {
      unsubState();
      unsubEvents();
    };
  }, [categoryFilter, search]);

  const handleToggleActive = async (item: CannedResponseDTO) => {
    try {
      const res = await toggleCannedResponseActiveAction(item.id);
      if (res.success && res.data) {
        setResponses((prev) =>
          prev.map((r) => (r.id === item.id ? res.data! : r))
        );
        showFeedback(res.message || "Status updated successfully.");
      } else {
        showFeedback(res.message || "Failed to update status.", "error");
      }
    } catch {
      showFeedback("Failed to update template response status.", "error");
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteCannedResponseAction(itemToDelete.id);
      if (res.success) {
        showFeedback(res.message || "Template response deleted successfully.");
        setItemToDelete(null);
        void fetchResponses();
      } else {
        showFeedback(res.message || "Failed to delete template response.", "error");
      }
    } catch {
      showFeedback("An error occurred while deleting the template response.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleModalSuccess = (saved: CannedResponseDTO, isNew: boolean) => {
    showFeedback(
      isNew
        ? `Template response /${saved.shortcut} created successfully.`
        : `Template response /${saved.shortcut} updated successfully.`
    );
    void fetchResponses();
  };

  const getCategoryBadgeColor = (cat: string): "gray" | "blue" | "amber" => {
    switch (cat) {
      case "PRODUK":
        return "blue";
      case "KULINER":
        return "amber";
      default:
        return "gray";
    }
  };

  return (
    <Box pt="2">
      {/* Feedback Alert */}
      {feedback && (
        <Box mb="4">
          <Callout.Root color={feedback.type === "success" ? "jade" : "red"} size="1">
            <Callout.Icon>
              {feedback.type === "success" ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
            </Callout.Icon>
            <Callout.Text>{feedback.text}</Callout.Text>
          </Callout.Root>
        </Box>
      )}

      {/* Control Bar: Search, Category Filter, Realtime Status, and Add Button */}
      <Flex justify="between" align="center" gap="3" wrap="wrap" mb="4">
        <Flex gap="3" align="center" style={{ flex: 1, minWidth: "260px" }}>
          <Box style={{ flex: 1, maxWidth: "340px" }}>
            <TextField.Root
              placeholder="Search shortcut or template..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              size="2"
            >
              <TextField.Slot>
                <Search size={15} style={{ color: "var(--gray-9)" }} />
              </TextField.Slot>
            </TextField.Root>
          </Box>

          <Box style={{ width: "160px" }}>
            <Select.Root
              value={categoryFilter}
              onValueChange={(val) => {
                setCategoryFilter(val);
                setPage(1);
              }}
              size="2"
            >
              <Select.Trigger style={{ width: "100%" }} />
              <Select.Content>
                <Select.Item value="ALL">All Categories</Select.Item>
                <Select.Item value="GENERAL">General</Select.Item>
                <Select.Item value="PRODUK">Produk</Select.Item>
                <Select.Item value="KULINER">Kuliner</Select.Item>
              </Select.Content>
            </Select.Root>
          </Box>

          <IconButton
            variant="ghost"
            color="gray"
            size="2"
            onClick={() => void fetchResponses()}
            title="Refresh template responses"
          >
            <RotateCw size={15} className={isLoading ? "animate-spin" : ""} />
          </IconButton>

          {/* Realtime Live WebSocket Indicator Badge */}
          <Tooltip content={isWsConnected ? "Realtime sync connected via WebSocket (/ws)" : "WebSocket connecting or offline"}>
            <Badge
              variant="soft"
              color={isWsConnected ? "jade" : "gray"}
              size="1"
              style={{ cursor: "default", userSelect: "none" }}
            >
              <span
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "9999px",
                  backgroundColor: isWsConnected ? "var(--jade-9)" : "var(--gray-8)",
                  display: "inline-block",
                  marginRight: "4px",
                }}
              />
              <span>{isWsConnected ? "Live WS" : "Connecting..."}</span>
            </Badge>
          </Tooltip>
        </Flex>

        <Button
          variant="solid"
          color="jade"
          size="2"
          onClick={() => {
            setSelectedItem(null);
            setIsModalOpen(true);
          }}
          style={{ cursor: "pointer" }}
        >
          <Plus size={15} />
          <span>Add Response</span>
        </Button>
      </Flex>

      {/* Table Section */}
      <Box
        style={{
          border: "1px solid var(--gray-a4)",
          borderRadius: "8px",
          overflow: "hidden",
          backgroundColor: "var(--color-surface)",
        }}
      >
        <Table.Root size="2">
          <Table.Header>
            <Table.Row style={{ backgroundColor: "var(--gray-2)" }}>
              <Table.ColumnHeaderCell style={{ width: "160px" }}>Shortcut</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell style={{ width: "200px" }}>Title</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Message Template</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell style={{ width: "110px" }}>Category</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell style={{ width: "100px", textAlign: "center" }}>
                Status
              </Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell style={{ width: "100px", textAlign: "right" }}>
                Actions
              </Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>

          <Table.Body>
            {isLoading ? (
              <Table.Row>
                <Table.Cell colSpan={6}>
                  <Flex justify="center" align="center" py="8" gap="2">
                    <Loader2 size={18} className="animate-spin" style={{ color: "var(--jade-11)" }} />
                    <Text size="2" color="gray">
                      Loading template responses...
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : responses.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={6}>
                  <Flex direction="column" justify="center" align="center" py="8" gap="2">
                    <MessageSquareCode size={28} style={{ color: "var(--gray-7)" }} />
                    <Text size="2" weight="medium" color="gray">
                      No template responses found
                    </Text>
                    <Text size="1" color="gray">
                      Click &ldquo;Add Response&rdquo; to create a new quick reply template.
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : (
              responses.map((item) => (
                <Table.Row key={item.id} align="center">
                  <Table.Cell>
                    <Badge variant="surface" color="jade" size="1">
                      <Text weight="bold">/{item.shortcut}</Text>
                    </Badge>
                  </Table.Cell>

                  <Table.Cell>
                    <Text size="2" weight="medium">
                      {item.title}
                    </Text>
                  </Table.Cell>

                  <Table.Cell>
                    <Text
                      size="2"
                      color="gray"
                      style={{
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        lineHeight: "1.4",
                        wordBreak: "break-word",
                      }}
                      title={item.content}
                    >
                      {item.content}
                    </Text>
                  </Table.Cell>

                  <Table.Cell>
                    <Badge variant="soft" color={getCategoryBadgeColor(item.category)} size="1">
                      {item.category}
                    </Badge>
                  </Table.Cell>

                  <Table.Cell style={{ textAlign: "center" }}>
                    <Flex justify="center" align="center" gap="2">
                      <Switch
                        size="1"
                        checked={item.isActive}
                        onCheckedChange={() => void handleToggleActive(item)}
                      />
                      <Text size="1" color={item.isActive ? "jade" : "gray"}>
                        {item.isActive ? "Active" : "Inactive"}
                      </Text>
                    </Flex>
                  </Table.Cell>

                  <Table.Cell style={{ textAlign: "right" }}>
                    <Flex justify="end" gap="1">
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="gray"
                        onClick={() => {
                          setSelectedItem(item);
                          setIsModalOpen(true);
                        }}
                        title="Edit response"
                        style={{ cursor: "pointer" }}
                      >
                        <Edit2 size={14} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="ghost"
                        color="red"
                        onClick={() => setItemToDelete(item)}
                        title="Delete response"
                        style={{ cursor: "pointer" }}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ))
            )}
          </Table.Body>
        </Table.Root>
      </Box>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <Flex justify="between" align="center" mt="4">
          <Text size="1" color="gray">
            Showing {responses.length} of {totalCount} template responses
          </Text>
          <Flex gap="2">
            <Button
              variant="outline"
              color="gray"
              size="1"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Text size="2" color="gray" style={{ display: "flex", alignItems: "center" }}>
              Page {page} of {totalPages}
            </Text>
            <Button
              variant="outline"
              color="gray"
              size="1"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </Flex>
        </Flex>
      )}

      {/* Create / Edit Modal */}
      <CannedResponseModal
        open={isModalOpen}
        onOpenChange={setIsModalOpen}
        responseItem={selectedItem}
        onSuccess={handleModalSuccess}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(itemToDelete)}
        onOpenChange={(open) => !open && setItemToDelete(null)}
        title="Delete Template Response"
        description={`Are you sure you want to delete the template response "/${itemToDelete?.shortcut}" (${itemToDelete?.title})? This action cannot be undone.`}
        confirmLabel={isDeleting ? "Deleting..." : "Delete Response"}
        color="red"
        busy={isDeleting}
        onConfirm={handleDelete}
      />
    </Box>
  );
}
