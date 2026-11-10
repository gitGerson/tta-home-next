import { prisma } from "@/lib/prisma";

export type MediaUploaderType = "CUSTOMER" | "AGENT";

export const mediaRepository = {
  async create(data: {
    key: string;
    roomId: string | null;
    uploaderType: MediaUploaderType;
    uploaderId: string;
    fileName: string;
    mimeType: string;
    size: number;
  }) {
    return prisma.mediaObject.create({ data });
  },

  async findByKey(key: string) {
    return prisma.mediaObject.findUnique({ where: { key } });
  },

  async findManyByKeys(keys: string[]) {
    if (keys.length === 0) return [];
    return prisma.mediaObject.findMany({ where: { key: { in: keys } } });
  },

  /**
   * Bind agent uploads that were not yet linked to a room.
   * Only rows still unbound are touched, so a key can never move rooms.
   */
  async bindToRoom(keys: string[], roomId: string) {
    if (keys.length === 0) return;
    await prisma.mediaObject.updateMany({
      where: { key: { in: keys }, roomId: null },
      data: { roomId },
    });
  },

  /**
   * True when the agent is (or was) assigned to any session in the room.
   */
  async isAgentAssignedInRoom(roomId: string, agentId: number): Promise<boolean> {
    const count = await prisma.conversationSession.count({
      where: { roomId, assignedAgentId: agentId },
    });
    return count > 0;
  },
};
