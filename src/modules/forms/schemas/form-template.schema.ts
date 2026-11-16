import { z } from "zod";

export const formFieldDefinitionSchema = z.object({
  id: z.string().min(1, "Field ID is required"),
  name: z
    .string()
    .min(1, "Field key name is required")
    .regex(/^[a-zA-Z0-9_]+$/, "Field key must be alphanumeric and underscore only"),
  label: z.string().min(1, "Field label is required").max(120),
  type: z.enum([
    "TEXT",
    "TEXTAREA",
    "SELECT",
    "RADIO",
    "CHECKBOX",
    "DATE",
    "NUMBER",
    "FILE",
  ]),
  placeholder: z.string().max(160).optional(),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1)).optional(),
  accept: z.string().optional(),
  maxSizeMb: z.number().int().min(1).max(50).default(10),
  helperText: z.string().max(200).optional(),
});

export const createFormTemplateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Code must be at least 2 characters")
    .max(64)
    .regex(/^[a-z0-9_-]+$/, "Code must contain only lowercase letters, numbers, hyphens, and underscores"),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.enum(["GENERAL", "PRODUK", "KULINER"]).default("GENERAL"),
  fields: z
    .array(formFieldDefinitionSchema)
    .min(1, "At least one form field is required")
    .superRefine((fields, ctx) => {
      const seen = new Set<string>();
      fields.forEach((field, index) => {
        if (seen.has(field.name)) {
          ctx.addIssue({
            code: "custom",
            message: `Duplicate field key "${field.name}"`,
            path: [index, "name"],
          });
        }
        seen.add(field.name);
      });
    }),
  isActive: z.boolean().default(true),
});

export const updateFormTemplateSchema = createFormTemplateSchema.extend({
  id: z.string().min(1, "Template ID is required"),
});

export const filterFormTemplateSchema = z.object({
  search: z.string().optional(),
  category: z.string().optional(),
  isActive: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(15),
});

export type CreateFormTemplateInput = z.infer<typeof createFormTemplateSchema>;
export type UpdateFormTemplateInput = z.infer<typeof updateFormTemplateSchema>;
export type FilterFormTemplateInput = z.infer<typeof filterFormTemplateSchema>;

