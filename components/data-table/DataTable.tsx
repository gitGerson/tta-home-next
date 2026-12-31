"use client";

import { useMemo, useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Flex,
  Heading,
  IconButton,
  Popover,
  Select,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Filter,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import type { DataTableColumn, DataTableProps } from "./types";

function compareValues(
  a: string | number | boolean,
  b: string | number | boolean
): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b));
}

export function DataTable<T>({
  title,
  data,
  getRowKey,
  columns,
  loading = false,
  skeletonRows = 5,
  showIndexColumn = true,
  defaultSortColumnId,
  defaultSortDirection = "desc",
  searchPlaceholder = "Search...",
  getSearchText,
  onRowClick,
  onAdd,
  addLabel = "Add",
  onTrashClick,
  trashCount = 0,
  headerActions,
  onOpenMobileMenu,
  defaultPageSize = 10,
  pageSizeOptions = [10, 25, 50],
  itemLabel = "items",
  emptyState,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [colFilters, setColFilters] = useState<Record<string, string>>({});

  const [showIndex, setShowIndex] = useState(showIndexColumn);
  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const col of columns) {
      init[col.id] = col.locked ? true : (col.defaultVisible ?? true);
    }
    return init;
  });

  const [sortColId, setSortColId] = useState<string | null>(
    defaultSortColumnId ?? null
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDirection);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const visibleColumns = useMemo(
    () => columns.filter((c) => c.locked || (visibleMap[c.id] ?? true)),
    [columns, visibleMap]
  );

  const activeFilterCount = useMemo(
    () =>
      Object.values(colFilters).filter(
        (v) => v && v.trim() !== "" && v !== "__all__"
      ).length,
    [colFilters]
  );

  const hasAnyFilter = activeFilterCount > 0 || search.trim().length > 0;

  const resetFilters = () => {
    setSearch("");
    setColFilters({});
    setPage(1);
  };

  const processedRows = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = data.filter((row) => {
      if (q) {
        const hay = getSearchText
          ? getSearchText(row).toLowerCase()
          : columns
              .map((c) => (c.filterValue ? c.filterValue(row) : ""))
              .join(" ")
              .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const col of columns) {
        const val = colFilters[col.id];
        if (!val || val.trim() === "" || val === "__all__") continue;
        const rowVal = col.filterValue ? col.filterValue(row) : "";
        if (col.filterType === "select") {
          if (rowVal.toLowerCase() !== val.toLowerCase()) return false;
        } else if (col.filterType === "text") {
          if (!rowVal.toLowerCase().includes(val.trim().toLowerCase())) {
            return false;
          }
        }
      }

      return true;
    });

    const sortCol = sortColId ? columns.find((c) => c.id === sortColId) : null;
    if (!sortCol?.sortValue) return filtered;

    return [...filtered].sort((a, b) => {
      const cmp = compareValues(sortCol.sortValue!(a), sortCol.sortValue!(b));
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [data, search, getSearchText, columns, colFilters, sortColId, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = processedRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const toggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortable || !col.sortValue) return;
    if (sortColId === col.id) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortColId(col.id);
      setSortDir("asc");
    }
  };

  const renderSortIcon = (colId: string) => {
    if (sortColId !== colId) {
      return <ArrowUpDown size={12} style={{ opacity: 0.45 }} />;
    }
    return sortDir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  };

  const totalColSpan = visibleColumns.length + (showIndex ? 1 : 0);

  return (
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
          {onOpenMobileMenu && (
            <Box display={{ initial: "block", md: "none" }}>
              <IconButton
                size="1"
                variant="ghost"
                color="gray"
                onClick={onOpenMobileMenu}
                aria-label="Open navigation menu"
              >
                <Menu size={18} />
              </IconButton>
            </Box>
          )}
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
            {title}
          </Heading>
        </Flex>

        <Flex align="center" gap="2" wrap="wrap">
          {hasAnyFilter && (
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
            placeholder={searchPlaceholder}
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
          {columns.some((c) => c.filterType && c.filterType !== "none") && (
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
          )}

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
                {showIndexColumn && (
                  <Flex
                    asChild
                    align="center"
                    gap="2"
                    style={{ cursor: "pointer" }}
                  >
                    <label>
                      <Checkbox
                        checked={showIndex}
                        onCheckedChange={(checked) => setShowIndex(Boolean(checked))}
                      />
                      <Text size="2">No</Text>
                    </label>
                  </Flex>
                )}
                {columns.map((col) =>
                  col.locked ? (
                    <Flex
                      key={col.id}
                      align="center"
                      gap="2"
                      style={{ opacity: 0.55 }}
                    >
                      <Checkbox checked disabled />
                      <Text size="2">{col.label}</Text>
                    </Flex>
                  ) : (
                    <Flex
                      key={col.id}
                      asChild
                      align="center"
                      gap="2"
                      style={{ cursor: "pointer" }}
                    >
                      <label>
                        <Checkbox
                          checked={visibleMap[col.id] ?? true}
                          onCheckedChange={(checked) =>
                            setVisibleMap((prev) => ({
                              ...prev,
                              [col.id]: Boolean(checked),
                            }))
                          }
                        />
                        <Text size="2">{col.label}</Text>
                      </label>
                    </Flex>
                  )
                )}
              </Flex>
            </Popover.Content>
          </Popover.Root>

          {/* Optional Trash Button */}
          {onTrashClick && (
            <Box style={{ position: "relative" }}>
              <IconButton
                variant="outline"
                color="gray"
                size="2"
                onClick={onTrashClick}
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
          )}

          {headerActions}

          {onAdd && (
            <Button
              color="jade"
              size="2"
              onClick={onAdd}
              style={{ cursor: "pointer" }}
            >
              <Plus size={15} />
              <span>{addLabel}</span>
            </Button>
          )}
        </Flex>
      </Flex>

      {/* Table */}
      <Box style={{ overflowX: "auto" }}>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              {showIndex && (
                <Table.ColumnHeaderCell style={{ width: "52px" }}>
                  No
                </Table.ColumnHeaderCell>
              )}
              {visibleColumns.map((col) => (
                <Table.ColumnHeaderCell
                  key={col.id}
                  align={col.align}
                  style={col.width ? { width: col.width } : undefined}
                >
                  {col.sortable && col.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col)}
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
                      <span>{col.label}</span>
                      {renderSortIcon(col.id)}
                    </button>
                  ) : (
                    col.label
                  )}
                </Table.ColumnHeaderCell>
              ))}
            </Table.Row>

            {showFilters && (
              <Table.Row style={{ backgroundColor: "var(--gray-a2)" }}>
                {showIndex && <Table.Cell />}
                {visibleColumns.map((col) => (
                  <Table.Cell key={`filter-${col.id}`}>
                    {col.filterType === "text" ? (
                      <TextField.Root
                        size="1"
                        placeholder="Filter"
                        value={colFilters[col.id] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setColFilters((prev) => ({ ...prev, [col.id]: v }));
                          setPage(1);
                        }}
                      />
                    ) : col.filterType === "select" ? (
                      <Select.Root
                        size="1"
                        value={colFilters[col.id] ?? "__all__"}
                        onValueChange={(v) => {
                          setColFilters((prev) => ({ ...prev, [col.id]: v }));
                          setPage(1);
                        }}
                      >
                        <Select.Trigger style={{ width: "100%" }} />
                        <Select.Content>
                          <Select.Item value="__all__">All</Select.Item>
                          {(col.filterOptions ?? []).map((opt) => (
                            <Select.Item key={opt.value} value={opt.value}>
                              {opt.label}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    ) : null}
                  </Table.Cell>
                ))}
              </Table.Row>
            )}
          </Table.Header>

          <Table.Body>
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <Table.Row key={`sk-${rIdx}`}>
                  {showIndex && (
                    <Table.Cell>
                      <div className="h-4 w-5 rounded bg-gray-200/80 animate-pulse" />
                    </Table.Cell>
                  )}
                  {visibleColumns.map((col) => (
                    <Table.Cell key={`sk-${rIdx}-${col.id}`} align={col.align}>
                      <div className="h-4 w-24 max-w-full rounded bg-gray-200/80 animate-pulse" />
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))
            ) : pageRows.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={totalColSpan}>
                  <Flex
                    direction="column"
                    align="center"
                    justify="center"
                    gap="2"
                    py="9"
                    style={{ textAlign: "center" }}
                  >
                    {emptyState.icon}
                    <Text size="3" weight="medium">
                      {emptyState.title}
                    </Text>
                    <Text size="2" color="gray">
                      {hasAnyFilter
                        ? (emptyState.filteredDescription ??
                          "Try adjusting your search or column filters.")
                        : emptyState.description}
                    </Text>
                    {onAdd && !hasAnyFilter && emptyState.actionLabel && (
                      <Button
                        color="jade"
                        mt="2"
                        onClick={onAdd}
                        style={{ cursor: "pointer" }}
                      >
                        <Plus size={15} />
                        <span>{emptyState.actionLabel}</span>
                      </Button>
                    )}
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : (
              pageRows.map((row, idx) => (
                <Table.Row
                  key={getRowKey(row)}
                  align="center"
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  style={onRowClick ? { cursor: "pointer" } : undefined}
                >
                  {showIndex && (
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
                  {visibleColumns.map((col) => (
                    <Table.Cell
                      key={col.id}
                      align={col.align}
                      onClick={
                        col.stopRowClick ? (e) => e.stopPropagation() : undefined
                      }
                    >
                      {col.render(row, (safePage - 1) * pageSize + idx)}
                    </Table.Cell>
                  ))}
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
            : `Showing ${processedRows.length} of ${data.length} ${itemLabel}`}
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
                {pageSizeOptions.map((sz) => (
                  <Select.Item key={sz} value={String(sz)}>
                    {sz}
                  </Select.Item>
                ))}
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
  );
}
