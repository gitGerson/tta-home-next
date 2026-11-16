import type { FormFieldDefinition, FormFieldType } from "@/modules/forms/types";

export interface FormAnswerRow {
  key: string;
  label: string;
  type?: FormFieldType;
  value: unknown;
}

/** Display text for one submitted answer value. */
export function formatFormValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "-";
  if (typeof val === "boolean") return val ? "Ya" : "Tidak";
  if (Array.isArray(val)) {
    if (val.length === 0) return "-";
    return val
      .map((item) =>
        typeof item === "object" && item !== null
          ? JSON.stringify(item)
          : String(item)
      )
      .join(", ");
  }
  if (typeof val === "object") {
    return JSON.stringify(val);
  }
  return String(val);
}

/**
 * Plain-text copy of submitted answers, one "Label: value" line per answer.
 * Line breaks inside a value are flattened so each answer stays on one line.
 */
export function buildFormAnswerText(
  formData: Record<string, unknown> | null | undefined,
  fields: FormFieldDefinition[] | null | undefined,
  formTitle?: string | null
): string {
  const lines = buildFormAnswerRows(formData, fields).map((row) => {
    const value = formatFormValue(row.value).replace(/\s*\r?\n\s*/g, " ").trim();
    return `${row.label}: ${value}`;
  });
  const title = formTitle?.trim();
  return (title ? [title, ...lines] : lines).join("\n");
}

/** Human-readable fallback label built from a stored answer key. */
export function humanizeFieldKey(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Pair submitted answers with their template field labels.
 * Template fields come first in template order; answers whose key is no
 * longer in the template (template edited or deleted) follow with a label
 * derived from the key.
 */
export function buildFormAnswerRows(
  formData: Record<string, unknown> | null | undefined,
  fields: FormFieldDefinition[] | null | undefined
): FormAnswerRow[] {
  const data = formData ?? {};
  const rows: FormAnswerRow[] = [];
  const used = new Set<string>();

  for (const field of fields ?? []) {
    if (!field?.name || used.has(field.name)) continue;
    if (!Object.prototype.hasOwnProperty.call(data, field.name)) continue;
    used.add(field.name);
    rows.push({
      key: field.name,
      label: field.label?.trim() || humanizeFieldKey(field.name),
      type: field.type,
      value: data[field.name],
    });
  }

  for (const [key, value] of Object.entries(data)) {
    if (used.has(key)) continue;
    rows.push({ key, label: humanizeFieldKey(key), value });
  }

  return rows;
}
