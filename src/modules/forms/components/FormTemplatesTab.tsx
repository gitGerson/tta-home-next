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
  FileText,
  Eye,
  Layers,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import {
  listFormTemplatesAction,
  toggleFormTemplateActiveAction,
  deleteFormTemplateAction,
} from "../actions";
import { FormBuilderModal } from "./FormBuilderModal";
import { FormPreviewModal } from "./FormPreviewModal";
import type { FormTemplateDTO } from "../types";
import { realtimeClient } from "@/realtime/client";

export function FormTemplatesTab() {
  const [templates, setTemplates] = useState<FormTemplateDTO[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal create/edit state
  const [selectedTemplate, setSelectedTemplate] = useState<FormTemplateDTO | null>(
    null
  );
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  // Preview Modal state
  const [previewTemplate, setPreviewTemplate] = useState<FormTemplateDTO | null>(
    null
  );
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Delete confirm dialog
  const [itemToDelete, setItemToDelete] = useState<FormTemplateDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchTemplates = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await listFormTemplatesAction({
        search: search.trim() || undefined,
        category: categoryFilter === "ALL" ? undefined : categoryFilter,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setTemplates(res.data.data);
        setTotalPages(res.data.totalPages);
        setTotalCount(res.data.total);
      } else {
        showFeedback(res.message || "Failed to load form templates.", "error");
      }
    } catch {
      showFeedback("Failed to load form templates.", "error");
    } finally {
      setIsLoading(false);
    }
  }, [search, categoryFilter, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTemplates();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchTemplates]);

  // Real-time synchronization
  useEffect(() => {
    const unsub = realtimeClient.subscribe(
      "forms:list",
      (event) => {
        if (event.type === "form_template.created") {
          const newItem = event.payload as FormTemplateDTO;
          setTemplates((prev) => {
            if (prev.some((item) => item.id === newItem.id)) return prev;
            return [newItem, ...prev];
          });
          setTotalCount((c) => c + 1);
        } else if (event.type === "form_template.updated") {
          const updatedItem = event.payload as FormTemplateDTO;
          setTemplates((prev) =>
            prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
          );
        } else if (event.type === "form_template.deleted") {
          const { id } = event.payload as { id: string };
          setTemplates((prev) => prev.filter((item) => item.id !== id));
          setTotalCount((c) => Math.max(0, c - 1));
        }
      }
    );

    const unsubState = realtimeClient.onStateChange((state) => {
      setIsWsConnected(state === "CONNECTED");
    });

    return () => {
      unsub();
      unsubState();
    };
  }, []);

  const handleToggleActive = async (template: FormTemplateDTO) => {
    const originalStatus = template.isActive;
    // Optimistic update
    setTemplates((prev) =>
      prev.map((item) =>
        item.id === template.id ? { ...item, isActive: !originalStatus } : item
      )
    );

    try {
      const res = await toggleFormTemplateActiveAction(template.id);
      if (res.success && res.data) {
        showFeedback(res.message || "Status updated.");
      } else {
        // Rollback
        setTemplates((prev) =>
          prev.map((item) =>
            item.id === template.id ? { ...item, isActive: originalStatus } : item
          )
        );
        showFeedback(res.message || "Failed to update status.", "error");
      }
    } catch {
      setTemplates((prev) =>
        prev.map((item) =>
          item.id === template.id ? { ...item, isActive: originalStatus } : item
        )
      );
      showFeedback("Failed to update status.", "error");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteFormTemplateAction(itemToDelete.id);
      if (res.success) {
        setTemplates((prev) => prev.filter((i) => i.id !== itemToDelete.id));
        setTotalCount((c) => Math.max(0, c - 1));
        showFeedback("Form template deleted successfully.");
        setItemToDelete(null);
      } else {
        showFeedback(res.message || "Failed to delete form template.", "error");
      }
    } catch {
      showFeedback("Failed to delete form template.", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Box className="space-y-4">
      {/* Header & Description */}
      <Flex justify="between" align="start" className="flex-col sm:flex-row gap-3">
        <Box>
          <Flex align="center" gap="2">
            <FileText size={20} className="text-emerald-600" />
            <Text size="4" weight="bold" className="text-neutral-900">
              Form Templates
            </Text>
            <Badge size="1" color={isWsConnected ? "green" : "gray"} variant="soft">
              {isWsConnected ? "Live" : "Connecting..."}
            </Badge>
          </Flex>
          <Text size="2" className="text-neutral-500 mt-1">
            Build and manage structured intake forms for product quality defects, restaurant complaints, and customer inquiries.
          </Text>
        </Box>

        <Button
          color="jade"
          size="2"
          onClick={() => {
            setSelectedTemplate(null);
            setIsBuilderOpen(true);
          }}
          className="cursor-pointer shrink-0"
        >
          <Plus size={16} className="mr-1.5" />
          Create Form Template
        </Button>
      </Flex>

      {/* Feedback banner */}
      {feedback && (
        <Callout.Root
          color={feedback.type === "success" ? "green" : "red"}
          size="1"
          className="animate-in fade-in duration-200"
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

      {/* Filters Toolbar */}
      <Flex gap="3" align="center" wrap="wrap" className="bg-neutral-50/70 p-3 rounded-xl border border-neutral-200/80">
        <Box className="flex-1 min-w-[220px]">
          <TextField.Root
            placeholder="Search by title or code..."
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

        <Box className="w-44">
          <Select.Root
            size="2"
            value={categoryFilter}
            onValueChange={(val) => {
              setCategoryFilter(val);
              setPage(1);
            }}
          >
            <Select.Trigger placeholder="All Categories" className="w-full" />
            <Select.Content>
              <Select.Item value="ALL">All Categories</Select.Item>
              <Select.Item value="GENERAL">General</Select.Item>
              <Select.Item value="PRODUK">Produk</Select.Item>
              <Select.Item value="KULINER">Kuliner</Select.Item>
            </Select.Content>
          </Select.Root>
        </Box>

        <IconButton
          variant="soft"
          color="gray"
          size="2"
          onClick={() => fetchTemplates()}
          title="Refresh List"
          disabled={isLoading}
        >
          <RotateCw size={15} className={isLoading ? "animate-spin" : ""} />
        </IconButton>
      </Flex>

      {/* Templates Table */}
      <Box className="border border-neutral-200 rounded-xl overflow-hidden bg-white shadow-xs">
        <Table.Root variant="surface">
          <Table.Header>
            <Table.Row className="bg-neutral-50/80">
              <Table.ColumnHeaderCell>Template Info</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-32">Category</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-28 text-center">Fields</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-32 text-center">Submissions</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-28 text-center">Status</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell className="w-32 text-right">Actions</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>

          <Table.Body>
            {isLoading && templates.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={6} className="h-44 text-center">
                  <Flex align="center" justify="center" direction="column" gap="2">
                    <Loader2 size={24} className="animate-spin text-emerald-600" />
                    <Text size="2" className="text-neutral-500">
                      Loading form templates...
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : templates.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={6} className="h-44 text-center">
                  <Flex align="center" justify="center" direction="column" gap="2">
                    <Layers size={28} className="text-neutral-300" />
                    <Text size="2" weight="medium" className="text-neutral-700">
                      No form templates found
                    </Text>
                    <Text size="1" className="text-neutral-500 max-w-sm">
                      {search || categoryFilter !== "ALL"
                        ? "Try clearing filters to find what you are looking for."
                        : "Click 'Create Form Template' above to design your first customer intake form."}
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : (
              templates.map((tpl) => (
                <Table.Row key={tpl.id} className="hover:bg-neutral-50/60 transition-colors">
                  <Table.Cell>
                    <Flex direction="column" gap="1">
                      <Flex align="center" gap="2">
                        <Text size="2" weight="bold" className="text-neutral-900">
                          {tpl.title}
                        </Text>
                        <code className="text-[11px] font-mono bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded">
                          #{tpl.code}
                        </code>
                      </Flex>
                      {tpl.description && (
                        <Text size="1" className="text-neutral-500 line-clamp-1">
                          {tpl.description}
                        </Text>
                      )}
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    <Badge
                      size="1"
                      color={
                        tpl.category === "PRODUK"
                          ? "indigo"
                          : tpl.category === "KULINER"
                          ? "orange"
                          : "gray"
                      }
                      variant="soft"
                    >
                      {tpl.category}
                    </Badge>
                  </Table.Cell>

                  <Table.Cell className="text-center">
                    <Text size="2" weight="medium" className="tabular-nums text-neutral-700">
                      {tpl.fields.length}
                    </Text>
                  </Table.Cell>

                  <Table.Cell className="text-center">
                    <Badge size="1" color={tpl.ticketCount ? "blue" : "gray"} variant="surface">
                      {tpl.ticketCount || 0} tickets
                    </Badge>
                  </Table.Cell>

                  <Table.Cell className="text-center">
                    <Flex justify="center" align="center">
                      <Tooltip content={tpl.isActive ? "Deactivate form" : "Activate form"}>
                        <Switch
                          checked={tpl.isActive}
                          onCheckedChange={() => handleToggleActive(tpl)}
                          size="1"
                          color="jade"
                        />
                      </Tooltip>
                    </Flex>
                  </Table.Cell>

                  <Table.Cell className="text-right">
                    <Flex justify="end" align="center" gap="1">
                      <Tooltip content="Preview Form">
                        <IconButton
                          variant="ghost"
                          color="gray"
                          size="1"
                          onClick={() => {
                            setPreviewTemplate(tpl);
                            setIsPreviewOpen(true);
                          }}
                        >
                          <Eye size={15} className="text-neutral-500 hover:text-emerald-600" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip content="Edit Template">
                        <IconButton
                          variant="ghost"
                          color="gray"
                          size="1"
                          onClick={() => {
                            setSelectedTemplate(tpl);
                            setIsBuilderOpen(true);
                          }}
                        >
                          <Edit2 size={15} className="text-neutral-500 hover:text-neutral-800" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip content="Delete Template">
                        <IconButton
                          variant="ghost"
                          color="red"
                          size="1"
                          onClick={() => setItemToDelete(tpl)}
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </Tooltip>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              ))
            )}
          </Table.Body>
        </Table.Root>

        {/* Pagination & Count footer */}
        {totalCount > 0 && (
          <Flex
            justify="between"
            align="center"
            className="p-3 bg-neutral-50/50 border-t border-neutral-200 text-xs text-neutral-500"
          >
            <span>
              Showing {templates.length} of {totalCount} templates
            </span>

            {totalPages > 1 && (
              <Flex gap="1">
                <Button
                  size="1"
                  variant="soft"
                  color="gray"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="px-2 py-1 text-neutral-700 font-medium">
                  {page} / {totalPages}
                </span>
                <Button
                  size="1"
                  variant="soft"
                  color="gray"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </Flex>
            )}
          </Flex>
        )}
      </Box>

      {/* Form Builder Modal (Create & Edit) */}
      <FormBuilderModal
        open={isBuilderOpen}
        onOpenChange={setIsBuilderOpen}
        template={selectedTemplate}
        onSuccess={(saved, isNew) => {
          showFeedback(
            `Form template "${saved.title}" ${isNew ? "created" : "updated"} successfully.`
          );
          fetchTemplates();
        }}
      />

      {/* Form Interactive Preview Modal */}
      <FormPreviewModal
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        template={previewTemplate}
      />

      {/* Delete Confirmation Alert Dialog */}
      <ConfirmDialog
        open={Boolean(itemToDelete)}
        onOpenChange={(open) => !open && setItemToDelete(null)}
        title="Delete Form Template"
        description={`Are you sure you want to delete form template "${itemToDelete?.title}" (${itemToDelete?.code})? This action cannot be undone.`}
        confirmLabel="Delete Template"
        color="red"
        busy={isDeleting}
        onConfirm={handleDeleteConfirm}
      />
    </Box>
  );
}

