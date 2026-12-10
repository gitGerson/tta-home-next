import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { UserFilterInput } from "../types";

export const userRepository = {
  /**
   * List users with optional search, role filter, and pagination.
   */
  async listUsers(filter: UserFilterInput) {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(100, Math.max(1, filter.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    if (filter.search) {
      const q = filter.search.trim();
      where.OR = [
        { name: { contains: q } },
        { displayName: { contains: q } },
        { username: { contains: q } },
        { email: { contains: q } },
      ];
    }

    if (filter.roleId) {
      where.userRoles = {
        some: {
          roleId: filter.roleId,
        },
      };
    }

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: "desc" },
        include: {
          userRoles: {
            include: {
              role: {
                select: { id: true, name: true, description: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      users,
    };
  },

  /**
   * Enable/disable an account. Disabling also revokes every issued session
   * (token version bump) and deactivates push device tokens. The "at least
   * one active super_admin" invariant is checked inside the transaction.
   */
  async setActive(id: number, isActive: boolean, superAdminRoleName: string) {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: isActive
          ? { isActive: true }
          : { isActive: false, tokenVersion: { increment: 1 } },
        select: { id: true, isActive: true, tokenVersion: true },
      });

      if (!isActive) {
        await tx.deviceToken.updateMany({
          where: { userId: id, isActive: true },
          data: { isActive: false },
        });

        const activeSuperAdmins = await tx.user.count({
          where: {
            isActive: true,
            userRoles: { some: { role: { name: superAdminRoleName } } },
          },
        });
        if (activeSuperAdmins < 1) {
          throw new Error("At least one active super_admin account is required.");
        }
      }

      return updated;
    });
  },

  /**
   * Invalidate every issued session for the user ("sign out all devices").
   */
  async bumpTokenVersion(id: number) {
    return prisma.user.update({
      where: { id },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true, tokenVersion: true },
    });
  },

  /**
   * Find single user with roles and permissions.
   */
  async getUserDetail(id: number) {
    return prisma.user.findUnique({
      where: { id },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });
  },

  /**
   * Update user details and optionally sync roles in transaction.
   */
  async updateUserWithRoles(
    id: number,
    data: { name?: string; displayName?: string | null; phone?: string | null; roleIds?: number[] }
  ) {
    return prisma.$transaction(async (tx) => {
      const updateData: Prisma.UserUpdateInput = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.displayName !== undefined) updateData.displayName = data.displayName;
      if (data.phone !== undefined) updateData.phone = data.phone;

      if (Object.keys(updateData).length > 0) {
        await tx.user.update({
          where: { id },
          data: updateData,
        });
      }

      if (data.roleIds !== undefined) {
        // Delete existing roles
        await tx.userRole.deleteMany({
          where: { userId: id },
        });

        // Insert new roles
        if (data.roleIds.length > 0) {
          await tx.userRole.createMany({
            data: data.roleIds.map((roleId) => ({
              userId: id,
              roleId,
            })),
          });
        }
      }

      return tx.user.findUnique({
        where: { id },
        include: {
          userRoles: {
            include: {
              role: {
                select: { id: true, name: true, description: true },
              },
            },
          },
        },
      });
    });
  },
};

