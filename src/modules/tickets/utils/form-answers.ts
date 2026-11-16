import type { FormFieldDefinition, FormFieldType } from "@/modules/forms/types";

export interface FormAnswerRow {
  key: string;
  label: string;
  type?: FormFieldType;
  value: unknown;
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
