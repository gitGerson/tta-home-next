import { rbacRepository } from "@/modules/rbac/repositories/rbac.repository";
import { prisma } from "@/lib/prisma";
import { INITIAL_PERMISSIONS, INITIAL_ROLES, ROLES } from "@/modules/rbac/constants";
import { ForbiddenError } from "@/lib/access";
import type { RoleDTO, PermissionDTO, CreateRoleInput, UpdateRoleInput } from "@/modules/rbac/types";

export const rbacService = {
  /**
   * List all system permissions.
   */
  async listPermissions(): Promise<PermissionDTO[]> {
    const permissions = await rbacRepository.getAllPermissions();
    return permissions.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      createdAt: p.createdAt,
    }));
  },

  /**
   * List all roles with their assigned permissions.
   */
  async listRoles(): Promise<RoleDTO[]> {
    const roles = await rbacRepository.getAllRoles();
    return roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      createdAt: r.createdAt,
      userCount: r._count?.userRoles ?? 0,
      permissions: r.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        name: rp.permission.name,
        description: rp.permission.description,
        createdAt: rp.permission.createdAt,
      })),
    }));
  },

  /**
   * Get role details by ID.
   */
  async getRoleById(id: number): Promise<RoleDTO | null> {
    const role = await rbacRepository.findRoleById(id);
    if (!role) return null;

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      createdAt: role.createdAt,
      permissions: role.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        name: rp.permission.name,
        description: rp.permission.description,
        createdAt: rp.permission.createdAt,
      })),
    };
  },

  /**
   * Create a new custom role.
   */
  async createRole(input: CreateRoleInput): Promise<RoleDTO> {
    const existing = await rbacRepository.findRoleByName(input.name);
    if (existing) {
      throw new Error(`Role with name "${input.name}" already exists`);
    }

    const created = await rbacRepository.createRole({
      name: input.name,
      description: input.description,
      permissionIds: input.permissionIds,
    });

    const fullRole = await rbacRepository.findRoleById(created.id);
    if (!fullRole) throw new Error("Role creation failed");

    return {
      id: fullRole.id,
      name: fullRole.name,
      description: fullRole.description,
      createdAt: fullRole.createdAt,
      permissions: fullRole.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        name: rp.permission.name,
        description: rp.permission.description,
        createdAt: rp.permission.createdAt,
      })),
    };
  },

  /**
   * Update existing role.
   */
  async updateRole(actorId: number, id: number, input: UpdateRoleInput): Promise<RoleDTO> {
    const existing = await rbacRepository.findRoleById(id);
    if (!existing) {
      throw new Error("Role not found");
    }

    await this.assertCanEditRole(actorId, existing.name);

    if (existing.name === ROLES.SUPER_ADMIN && input.name && input.name !== existing.name) {
      throw new Error("The super_admin role cannot be renamed.");
    }

    if (input.name && input.name !== existing.name) {
      const nameConflict = await rbacRepository.findRoleByName(input.name);
      if (nameConflict) {
        throw new Error(`Role name "${input.name}" is already taken`);
      }
    }

    await rbacRepository.updateRole(id, {
      name: input.name,
      description: input.description,
      permissionIds: input.permissionIds,
    });

    const updated = await rbacRepository.findRoleById(id);
    if (!updated) throw new Error("Failed to retrieve updated role");

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      createdAt: updated.createdAt,
      permissions: updated.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        name: rp.permission.name,
        description: rp.permission.description,
        createdAt: rp.permission.createdAt,
      })),
    };
  },

  /**
   * Delete a role.
   */
  async deleteRole(actorId: number, id: number): Promise<void> {
    const role = await rbacRepository.findRoleById(id);
    if (!role) {
      throw new Error("Role not found");
    }

    if (role.name === ROLES.SUPER_ADMIN) {
      throw new Error("System super_admin role cannot be deleted");
    }

    await this.assertCanEditRole(actorId, role.name);

    await rbacRepository.deleteRole(id);
  },

  /**
   * Delegation guard for user role assignment.
   * Non-super_admin actors may not change their own roles, nor grant or
   * revoke the super_admin role. The "at least one super_admin" invariant is
   * enforced for everyone inside the sync transaction.
   */
  async assertCanAssignRoles(
    actorId: number,
    targetUserId: number,
    nextRoleIds: number[]
  ): Promise<void> {
    const actorRoles = await rbacRepository.getUserRoles(actorId);
    if (actorRoles.includes(ROLES.SUPER_ADMIN)) return;

    if (actorId === targetUserId) {
      throw new ForbiddenError("You cannot change your own roles.");
    }

    const [targetRoles, nextRoleNames] = await Promise.all([
      rbacRepository.getUserRoles(targetUserId),
      rbacRepository.getRoleNamesByIds(nextRoleIds),
    ]);

    if (
      targetRoles.includes(ROLES.SUPER_ADMIN) ||
      nextRoleNames.includes(ROLES.SUPER_ADMIN)
    ) {
      throw new ForbiddenError("Only a super_admin can grant or revoke the super_admin role.");
    }
  },

  /**
   * Delegation guard for editing or deleting a role.
   */
  async assertCanEditRole(actorId: number, roleName: string): Promise<void> {
    const actorRoles = await rbacRepository.getUserRoles(actorId);
    if (actorRoles.includes(ROLES.SUPER_ADMIN)) return;

    if (roleName === ROLES.SUPER_ADMIN) {
      throw new ForbiddenError("Only a super_admin can modify the super_admin role.");
    }
    if (actorRoles.includes(roleName)) {
      throw new ForbiddenError("You cannot modify a role that is assigned to you.");
    }
  },

  /**
   * Assign or sync roles for a user (guarded).
   */
  async assignUserRoles(
    actorId: number,
    userId: number,
    roleIds: number[]
  ): Promise<string[]> {
    await this.assertCanAssignRoles(actorId, userId, roleIds);
    await rbacRepository.syncUserRoles(userId, roleIds);
    return rbacRepository.getUserRoles(userId);
  },

  /**
   * Idempotent initialization / seeder for initial CRM permissions and roles.
   */
  async seedDefaultRbac() {
    // 1. Upsert permissions
    for (const p of INITIAL_PERMISSIONS) {
      await prisma.permission.upsert({
        where: { name: p.name },
        update: { description: p.description },
        create: {
          name: p.name,
          description: p.description,
        },
      });
    }

    // Delete permissions not in INITIAL_PERMISSIONS
    const activePermNames = INITIAL_PERMISSIONS.map((p) => p.name);
    await prisma.permission.deleteMany({
      where: {
        name: {
          notIn: activePermNames,
        },
      },
    });

    // 2. Fetch all permission records
    const allPermissions = await prisma.permission.findMany();
    const permMap = new Map(allPermissions.map((p) => [p.name, p.id]));

    // 3. Upsert initial roles with permissions
    for (const r of INITIAL_ROLES) {
      const role = await prisma.role.upsert({
        where: { name: r.name },
        update: { description: r.description },
        create: {
          name: r.name,
          description: r.description,
        },
      });

      // Map permission names to IDs
      const targetIds = r.permissions
        .map((pName) => permMap.get(pName))
        .filter((id): id is number => typeof id === "number");

      // Re-sync role permissions
      await prisma.rolePermission.deleteMany({
        where: { roleId: role.id },
      });

      if (targetIds.length > 0) {
        await prisma.rolePermission.createMany({
          data: targetIds.map((permissionId) => ({
            roleId: role.id,
            permissionId,
          })),
        });
      }
    }

    // 4. Ensure "admin" user is assigned the super_admin role
    const superAdminRole = await prisma.role.findUnique({
      where: { name: ROLES.SUPER_ADMIN },
    });
    const adminUser = await prisma.user.findUnique({
      where: { username: "admin" },
      include: { userRoles: true },
    });

    if (adminUser && superAdminRole) {
      const hasSuperAdmin = adminUser.userRoles.some((ur) => ur.roleId === superAdminRole.id);
      if (!hasSuperAdmin) {
        await prisma.userRole.create({
          data: {
            userId: adminUser.id,
            roleId: superAdminRole.id,
          },
        });
      }
    }

    return {
      success: true,
      permissionsCount: allPermissions.length,
      rolesCount: INITIAL_ROLES.length,
    };
  },
};

