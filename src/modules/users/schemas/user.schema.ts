import { z } from "zod";

export const userFilterSchema = z.object({
  search: z.string().optional(),
  roleId: z.number().int().positive().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
});

export const updateManagedUserSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100).optional(),
  displayName: z
    .string()
    .trim()
    .max(100, "Display name must be at most 100 characters")
    .nullable()
    .optional(),
  phone: z.string().max(20).nullable().optional(),
  roleIds: z.array(z.number().int().positive()).optional(),
});

export type UserFilterSchemaType = z.infer<typeof userFilterSchema>;
export type UpdateManagedUserSchemaType = z.infer<typeof updateManagedUserSchema>;

