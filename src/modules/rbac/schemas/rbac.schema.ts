import { z } from "zod";

export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(100, "Role name must not exceed 100 characters")
    .regex(/^[a-z0-9_-]+$/, "Role name must contain only lowercase letters, numbers, hyphens, and underscores"),
  description: z.string().trim().max(255).optional(),
  permissionIds: z.array(z.number().int().positive()).optional(),
});

export const updateRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(100, "Role name must not exceed 100 characters")
    .regex(/^[a-z0-9_-]+$/, "Role name must contain only lowercase letters, numbers, hyphens, and underscores")
    .optional(),
  description: z.string().trim().max(255).optional(),
  permissionIds: z.array(z.number().int().positive()).optional(),
});

export const assignUserRolesSchema = z.object({
  userId: z.number().int().positive("Invalid user ID"),
  roleIds: z.array(z.number().int().positive("Invalid role ID")),
});

export type CreateRoleSchemaInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleSchemaInput = z.infer<typeof updateRoleSchema>;
export type AssignUserRolesSchemaInput = z.infer<typeof assignUserRolesSchema>;

