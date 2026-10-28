export type FormFieldType =
  | "TEXT"
  | "TEXTAREA"
  | "SELECT"
  | "RADIO"
  | "CHECKBOX"
  | "DATE"
  | "NUMBER"
  | "FILE";

export interface FormFieldDefinition {
  id: string;
  name: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  required: boolean;
  options?: string[]; // for SELECT, RADIO, CHECKBOX
  accept?: string; // for FILE, e.g. "image/*,.pdf"
  maxSizeMb?: number; // max file size in MB, defaults to 10
  helperText?: string;
}

export interface FormTemplateDTO {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  category: string; // "GENERAL" | "PRODUK" | "KULINER"
  fields: FormFieldDefinition[];
  isActive: boolean;
  ticketCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface FormTemplateFilterInput {
  search?: string;
  category?: string;
  isActive?: boolean;
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export interface FormSubmittedFile {
  fieldName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  s3Key: string;
}

