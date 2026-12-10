import { userRepository } from "../repositories/user.repository";
import { rbacService } from "@/modules/rbac/services/rbac.service";
import { ROLES } from "@/modules/rbac/constants";
import { ForbiddenError, getUserRoles } from "@/lib/access";
import { publishUserSessionsRevoked } from "@/realtime/publisher";
import type {
  UserFilterInput,
  PaginatedResult,
  UserListItemDTO,
  UserDetailDTO,
} from "../types";

export const userService = {
  /**
   * List users with pagination and search.
   */
  async listUsers(filter: UserFilterInput): Promise<PaginatedResult<UserListItemDTO>> {
    const res = await userRepository.listUsers(filter);

    const items: UserListItemDTO[] = res.users.map((u) => ({
      id: u.id,
      username: u.username,
      name: u.name,
      displayName: u.displayName,
      email: u.email,
      phone: u.phone,
      profilePicture: u.profilePicture,
      domain: u.domain,
      isActive: u.isActive,
      roles: u.userRoles.map((ur) => ur.role.name),
      createdAt: u.createdAt,
    }));

    return {
      data: items,
      total: res.total,
      page: res.page,
      limit: res.limit,
      totalPages: res.totalPages,
    };
  },

  /**
   * Get comprehensive user details with assigned roles and resolved permissions.
   */
  async getUserById(id: number): Promise<UserDetailDTO | null> {
    const user = await userRepository.getUserDetail(id);
    if (!user) return null;

    const roles = user.userRoles.map((ur) => ({
      id: ur.role.id,
      name: ur.role.name,
      description: ur.role.description,
    }));

    const permissionSet = new Set<string>();
    for (const ur of user.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.name);
      }
    }

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      profilePicture: user.profilePicture,
      domain: user.domain,
      isActive: user.isActive,
      roles,
      permissions: Array.from(permissionSet),
      createdAt: user.createdAt,
    };
  },

  /**
   * Update user details and roles.
   */
  async updateUser(
    actorId: number,
    id: number,
    data: { name?: string; displayName?: string | null; phone?: string | null; roleIds?: number[] }
  ): Promise<UserListItemDTO> {
    // Role changes go through the RBAC delegation guard (self-edit,
    // super_admin grant/revoke, last-super_admin invariant).
    if (data.roleIds !== undefined) {
      await rbacService.assignUserRoles(actorId, id, data.roleIds);
    }

    const updated = await userRepository.updateUserWithRoles(id, {
      name: data.name,
      displayName: data.displayName,
      phone: data.phone,
    });
    if (!updated) {
      throw new Error("User not found");
    }

    return {
      id: updated.id,
      username: updated.username,
      name: updated.name,
      displayName: updated.displayName,
      email: updated.email,
      phone: updated.phone,
      profilePicture: updated.profilePicture,
      domain: updated.domain,
      isActive: updated.isActive,
      roles: updated.userRoles.map((ur) => ur.role.name),
      createdAt: updated.createdAt,
    };
  },

  /**
   * Guard for account status changes by a non-super_admin actor:
   * nobody can disable themselves; only a super_admin can disable a super_admin.
   */
  async assertCanSetActive(actorId: number, targetUserId: number, isActive: boolean): Promise<void> {
    if (isActive) return;
    if (actorId === targetUserId) {
      throw new ForbiddenError("You cannot disable your own account.");
    }
    const [actorRoles, targetRoles] = await Promise.all([
      getUserRoles(actorId),
      getUserRoles(targetUserId),
    ]);
    if (targetRoles.includes(ROLES.SUPER_ADMIN) && !actorRoles.includes(ROLES.SUPER_ADMIN)) {
      throw new ForbiddenError("Only a super_admin can disable a super_admin account.");
    }
  },

  /**
   * Enable or disable an account. Disabling revokes all sessions immediately
   * (web via token version, WebSocket via a revoke event).
   */
  async setUserActive(actorId: number, targetUserId: number, isActive: boolean): Promise<void> {
    await this.assertCanSetActive(actorId, targetUserId, isActive);
    await userRepository.setActive(targetUserId, isActive, ROLES.SUPER_ADMIN);
    if (!isActive) {
      await publishUserSessionsRevoked(targetUserId);
    }
  },

  /**
   * "Sign out all devices": invalidate every issued session for the user.
   * Allowed for yourself; for others, a non-super_admin cannot target a super_admin.
   */
  async revokeUserSessions(actorId: number, targetUserId: number): Promise<void> {
    if (actorId !== targetUserId) {
      const [actorRoles, targetRoles] = await Promise.all([
        getUserRoles(actorId),
        getUserRoles(targetUserId),
      ]);
      if (targetRoles.includes(ROLES.SUPER_ADMIN) && !actorRoles.includes(ROLES.SUPER_ADMIN)) {
        throw new ForbiddenError("Only a super_admin can sign out a super_admin.");
      }
    }
    await userRepository.bumpTokenVersion(targetUserId);
    await publishUserSessionsRevoked(targetUserId);
  },
};

