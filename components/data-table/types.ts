import type { ReactNode } from "react";

export type DataTableFilterType = "none" | "text" | "select";

export interface DataTableFilterOption {
  value: string;
  label: string;
}

export interface DataTableColumn<T> {
  /** Unique column identifier */
  id: string;
  /** Header label */
  label: string;
  /** Fixed or min CSS width (e.g. "130px") */
  width?: string;
  /** Cell alignment */
  align?: "left" | "center" | "right";
  /** Whether column is visible by default (default: true) */
  defaultVisible?: boolean;
  /** Lock column on (cannot be unchecked in column visibility menu) */
  locked?: boolean;
  /** Enable header sort button */
  sortable?: boolean;
  /** Extract comparable value for sorting (string, number, or boolean) */
  sortValue?: (row: T) => string | number | boolean;
  /** Inline column filter mode when filter row is toggled open */
  filterType?: DataTableFilterType;
  /** Options for select filterType */
  filterOptions?: DataTableFilterOption[];
  /** Extract string value used for inline text/select filtering */
  filterValue?: (row: T) => string;
  /** Stop row click propagation for interactive cells (switches, action buttons) */
  stopRowClick?: boolean;
  /** Render cell content */
  render: (row: T, rowIndex: number) => ReactNode;
}

export interface DataTableEmptyState {
  icon?: ReactNode;
  title: string;
  description?: string;
  filteredDescription?: string;
  actionLabel?: string;
}

export interface DataTableProps<T> {
  /** Card header title */
  title: string;
  /** Dataset rows */
  data: T[];
  /** Unique key extractor for each row */
  getRowKey: (row: T) => string | number;
  /** Column definitions */
  columns: DataTableColumn<T>[];
  /** Show loading skeleton rows */
  loading?: boolean;
  /** Skeleton row count (default: 5) */
  skeletonRows?: number;
  /** Show 1-based "No" index column (default: true) */
  showIndexColumn?: boolean;
  /** Default sort column ID */
  defaultSortColumnId?: string;
  /** Default sort direction */
  defaultSortDirection?: "asc" | "desc";
  /** Placeholder for the global search box */
  searchPlaceholder?: string;
  /** Extract searchable text for global search (defaults to all column filterValues) */
  getSearchText?: (row: T) => string;
  /** Callback when a row is clicked */
  onRowClick?: (row: T) => void;
  /** Optional primary Add button handler */
  onAdd?: () => void;
  /** Label for the Add button (default: "Add") */
  addLabel?: string;
  /** Optional Trash button handler */
  onTrashClick?: () => void;
  /** Trash badge count */
  trashCount?: number;
  /** Extra controls rendered in the card header (before Add) */
  headerActions?: ReactNode;
  /** Optional mobile menu button callback */
  onOpenMobileMenu?: () => void;
  /** Default page size (default: 10) */
  defaultPageSize?: number;
  /** Selectable page sizes (default: [10, 25, 50]) */
  pageSizeOptions?: number[];
  /** Label suffix for pagination summary (default: "items") */
  itemLabel?: string;
  /** Empty state copy */
  emptyState: DataTableEmptyState;
}
