"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission, hasAnyPermission, hasRole } from "@/lib/access";
import { PERMISSIONS, ROLES } from "./constants";
import { rbacService } from "./services/rbac.service";
import {
  createRoleSchema,
  updateRoleSchema,
  assignUserRolesSchema,
} from "./schemas/rbac.schema";
import type { ActionResponse, RoleDTO, PermissionDTO } from "./types";

export async function listRolesAction(): Promise<ActionResponse<RoleDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.ROLES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to view roles." };
  }

  try {
    const roles = await rbacService.listRoles();
    return { success: true, data: roles };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to list roles" };
  }
}

export async function listPermissionsAction(): Promise<ActionResponse<PermissionDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.USERS_READ,
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.ROLES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to view permissions." };
  }

  try {
    const permissions = await rbacService.listPermissions();
    return { success: true, data: permissions };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to list permissions" };
  }
}

export async function createRoleAction(
  rawInput: unknown
): Promise<ActionResponse<RoleDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.ROLES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to create roles." };
  }

  const parsed = createRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const role = await rbacService.createRole(parsed.data);
    revalidatePath("/settings");
    return {
      success: true,
      message: `Role "${role.name}" created successfully`,
      data: role,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to create role",
    };
  }
}

export async function updateRoleAction(
  roleId: number,
  rawInput: unknown
): Promise<ActionResponse<RoleDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.ROLES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to update roles." };
  }

  const parsed = updateRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const role = await rbacService.updateRole(session.userId, roleId, parsed.data);
    revalidatePath("/settings");
    return {
      success: true,
      message: `Role "${role.name}" updated successfully`,
      data: role,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to update role",
    };
  }
}

export async function deleteRoleAction(
  roleId: number
): Promise<ActionResponse<void>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.ROLES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to delete roles." };
  }

  try {
    await rbacService.deleteRole(session.userId, roleId);
    revalidatePath("/settings");
    return {
      success: true,
      message: "Role deleted successfully",
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to delete role",
    };
  }
}

export async function assignUserRolesAction(
  rawInput: unknown
): Promise<ActionResponse<string[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. Insufficient permissions to assign roles." };
  }

  const parsed = assignUserRolesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const roles = await rbacService.assignUserRoles(
      session.userId,
      parsed.data.userId,
      parsed.data.roleIds
    );
    revalidatePath("/settings");
    return {
      success: true,
      message: "User roles updated successfully",
      data: roles,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to update user roles",
    };
  }
}

/**
 * UI capabilities for the Roles tab. Only drives what is shown — every action
 * still enforces its own permission check on the server.
 */
export async function getRbacCapabilitiesAction(): Promise<
  ActionResponse<{ canSeedDefaults: boolean }>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const isSuperAdmin = await hasRole(session.userId, ROLES.SUPER_ADMIN);
  return { success: true, data: { canSeedDefaults: isSuperAdmin } };
}

export async function seedRbacAction(): Promise<ActionResponse<{ permissionsCount: number; rolesCount: number }>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasRole(session.userId, ROLES.SUPER_ADMIN);
  if (!allowed) {
    return { success: false, message: "Forbidden. Only a super_admin can seed RBAC defaults." };
  }

  try {
    const result = await rbacService.seedDefaultRbac();
    revalidatePath("/settings");
    return {
      success: true,
      message: `Seeded ${result.permissionsCount} permissions and ${result.rolesCount} roles`,
      data: result,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to seed RBAC defaults",
    };
  }
}

