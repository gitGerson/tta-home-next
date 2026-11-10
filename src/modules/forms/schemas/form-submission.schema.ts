import { z } from "zod";
import type { FormFieldDefinition } from "../types";

const MAX_TEXT = 2000;
const MAX_TEXTAREA = 5000;

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

function fieldSchema(field: FormFieldDefinition): z.ZodTypeAny {
  const options = field.options ?? [];
  let base: z.ZodTypeAny;

  switch (field.type) {
    case "TEXT":
      base = z.string().trim().max(MAX_TEXT, `"${field.label}" terlalu panjang.`);
      break;
    case "TEXTAREA":
      base = z.string().trim().max(MAX_TEXTAREA, `"${field.label}" terlalu panjang.`);
      break;
    case "NUMBER":
      // Client keeps numbers as strings; validate the format, keep the shape
      base = z
        .union([z.string(), z.number()])
        .transform((v) => String(v).trim())
        .refine((v) => v === "" || /^-?\d+(\.\d+)?$/.test(v), {
          message: `"${field.label}" harus berupa angka.`,
        });
      break;
    case "DATE":
      base = z
        .string()
        .trim()
        .refine((v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))), {
          message: `"${field.label}" harus berupa tanggal yang valid.`,
        });
      break;
    case "SELECT":
    case "RADIO":
      base = z
        .string()
        .trim()
        .refine((v) => v === "" || options.includes(v), {
          message: `Pilihan "${field.label}" tidak valid.`,
        });
      break;
    case "CHECKBOX":
      base = z
        .array(z.string())
        .max(Math.max(options.length, 1))
        .refine((arr) => arr.every((v) => options.includes(v)), {
          message: `Pilihan "${field.label}" tidak valid.`,
        });
      break;
    case "FILE":
      // Value is the display file name; the object itself is verified separately
      base = z.string().trim().max(255);
      break;
    default:
      base = z.never();
  }

  const withRequired = base.refine((v) => !field.required || !isEmpty(v), {
    message: `Kolom "${field.label}" wajib diisi.`,
  });

  // Optional fields may be omitted entirely
  return field.required ? withRequired : withRequired.optional();
}

/**
 * Build a strict Zod schema for a customer's answers to a form template.
 * Unknown keys are stripped; option fields must match configured options.
 */
export function buildFormSubmissionSchema(fields: FormFieldDefinition[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    shape[field.name] = fieldSchema(field);
  }
  return z.object(shape).strip();
}

export const customerFormAttachmentSchema = z.object({
  s3Key: z.string().min(1).max(512),
  fileName: z.string().max(255).optional(),
  fileSize: z.number().optional(),
  mimeType: z.string().max(128).optional(),
});

export const submitCustomerFormSchema = z.object({
  sessionToken: z.string().trim().min(16).max(128),
  templateId: z.string().trim().min(1).max(64),
  formData: z.record(z.string(), z.unknown()),
  attachments: z.array(customerFormAttachmentSchema).max(10).optional(),
});

export type SubmitCustomerFormInput = z.infer<typeof submitCustomerFormSchema>;
