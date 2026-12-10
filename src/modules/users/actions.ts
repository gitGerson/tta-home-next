"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { userService } from "./services/user.service";
import { userFilterSchema, updateManagedUserSchema } from "./schemas/user.schema";
import type {
  ActionResponse,
  PaginatedResult,
  UserListItemDTO,
  UserDetailDTO,
  UserFilterInput,
} from "./types";

export async function listUsersAction(
  filter: UserFilterInput
): Promise<ActionResponse<PaginatedResult<UserListItemDTO>>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_READ);
  if (!allowed) {
    return { success: false, message: "Forbidden. You do not have permission to view users." };
  }

  const parsed = userFilterSchema.safeParse(filter);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await userService.listUsers(parsed.data);
    return { success: true, data: result };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to list users" };
  }
}

export async function getUserDetailAction(id: number): Promise<ActionResponse<UserDetailDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_READ);
  if (!allowed) {
    return { success: false, message: "Forbidden. You do not have permission to view user details." };
  }

  try {
    const user = await userService.getUserById(id);
    if (!user) {
      return { success: false, message: "User not found" };
    }
    return { success: true, data: user };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to get user" };
  }
}

export async function updateManagedUserAction(
  id: number,
  data: { name?: string; displayName?: string | null; phone?: string | null; roleIds?: number[] }
): Promise<ActionResponse<UserListItemDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. You do not have permission to manage users." };
  }

  const parsed = updateManagedUserSchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const updated = await userService.updateUser(session.userId, id, parsed.data);
    revalidatePath("/settings");
    return { success: true, message: "User updated successfully", data: updated };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update user" };
  }
}


export async function setUserActiveAction(
  userId: number,
  isActive: boolean
): Promise<ActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. You do not have permission to manage users." };
  }

  if (!Number.isInteger(userId) || userId <= 0 || typeof isActive !== "boolean") {
    return { success: false, message: "Invalid input." };
  }

  try {
    await userService.setUserActive(session.userId, userId, isActive);
    revalidatePath("/settings");
    return {
      success: true,
      message: isActive ? "Account enabled." : "Account disabled and signed out of all devices.",
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update account status." };
  }
}

export async function revokeUserSessionsAction(userId: number): Promise<ActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  if (!Number.isInteger(userId) || userId <= 0) {
    return { success: false, message: "Invalid input." };
  }

  // Anyone may sign out their own devices; managing others needs users.manage
  if (userId !== session.userId) {
    const allowed = await hasPermission(session.userId, PERMISSIONS.USERS_MANAGE);
    if (!allowed) {
      return { success: false, message: "Forbidden. You do not have permission to manage users." };
    }
  }

  try {
    await userService.revokeUserSessions(session.userId, userId);
    return { success: true, message: "Signed out of all devices." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to sign out devices." };
  }
}
