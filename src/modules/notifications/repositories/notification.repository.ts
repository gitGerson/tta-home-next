import { prisma } from "@/lib/prisma";

export const notificationRepository = {
  async upsertDeviceToken(data: {
    userId: number;
    token: string;
    platform: string;
    userAgent?: string;
  }) {
    const now = new Date();
    return prisma.deviceToken.upsert({
      where: { token: data.token },
      create: {
        userId: data.userId,
        token: data.token,
        platform: data.platform,
        userAgent: data.userAgent ?? null,
        isActive: true,
        lastSeenAt: now,
      },
      update: {
        userId: data.userId,
        platform: data.platform,
        userAgent: data.userAgent ?? undefined,
        isActive: true,
        lastSeenAt: now,
      },
    });
  },

  async findActiveTokensByUserId(userId: number) {
    return prisma.deviceToken.findMany({
      where: {
        userId,
        isActive: true,
      },
      orderBy: {
        lastSeenAt: "desc",
      },
    });
  },

  async deactivateTokenForUser(userId: number, token: string) {
    return prisma.deviceToken.updateMany({
      where: {
        userId,
        token,
      },
      data: {
        isActive: false,
      },
    });
  },

  async deactivateTokensBatch(tokens: string[]) {
    if (tokens.length === 0) return { count: 0 };
    return prisma.deviceToken.updateMany({
      where: {
        token: { in: tokens },
      },
      data: {
        isActive: false,
      },
    });
  },

  async countActiveTokensForUser(userId: number) {
    return prisma.deviceToken.count({
      where: {
        userId,
        isActive: true,
      },
    });
  },
};
