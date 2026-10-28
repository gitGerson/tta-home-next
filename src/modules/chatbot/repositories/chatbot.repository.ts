import { prisma } from "@/lib/prisma";
import type { FlowGraphData } from "../types";
import { DEFAULT_STARTER_GRAPH } from "../constants";

export const chatbotRepository = {
  async findMany() {
    return prisma.chatbotFlow.findMany({
      orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async findById(id: string) {
    return prisma.chatbotFlow.findUnique({
      where: { id },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async findActivePublished() {
    return prisma.chatbotFlow.findFirst({
      where: {
        status: "PUBLISHED",
        isActive: true,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async create(data: {
    name: string;
    description?: string | null;
    createdById?: number | null;
    channelIds?: string[];
    graphData?: FlowGraphData;
  }) {
    return prisma.chatbotFlow.create({
      data: {
        name: data.name,
        description: data.description,
        status: "DRAFT",
        version: 1,
        isActive: false,
        channelIds: data.channelIds || [],
        graphData: (data.graphData || DEFAULT_STARTER_GRAPH) as unknown as object,
        createdById: data.createdById,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async updateChannels(id: string, channelIds: string[]) {
    return prisma.chatbotFlow.update({
      where: { id },
      data: {
        channelIds,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async updateGraph(
    id: string,
    data: {
      graphData: FlowGraphData;
      name?: string;
      description?: string | null;
    }
  ) {
    return prisma.chatbotFlow.update({
      where: { id },
      data: {
        graphData: data.graphData as unknown as object,
        name: data.name,
        description: data.description,
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async publish(id: string, notes?: string | null, releasedById?: number | null) {
    return prisma.$transaction(async (tx) => {
      // 1. Set all currently active flows to inactive
      await tx.chatbotFlow.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      // 2. Fetch target flow
      const target = await tx.chatbotFlow.findUnique({ where: { id } });
      if (!target) throw new Error("Flow not found");

      const releaseVersion = target.version;

      // 3. Create historical snapshot of this release
      await tx.chatbotFlowSnapshot.create({
        data: {
          flowId: target.id,
          version: releaseVersion,
          name: target.name,
          channelIds: target.channelIds || [],
          graphData: target.graphData as any,
          notes: notes || `Release version ${releaseVersion}`,
          releasedById: releasedById || target.createdById,
        },
      });

      // 4. Mark target flow as published and active, preparing next increment version
      return tx.chatbotFlow.update({
        where: { id },
        data: {
          status: "PUBLISHED",
          isActive: true,
          publishedAt: new Date(),
          version: releaseVersion + 1,
        },
        include: {
          createdBy: {
            select: { id: true, name: true, username: true },
          },
        },
      });
    });
  },

  async rollbackToSnapshot(flowId: string, snapshotId: string) {
    return prisma.$transaction(async (tx) => {
      const snapshot = await tx.chatbotFlowSnapshot.findUnique({
        where: { id: snapshotId },
      });
      if (!snapshot || snapshot.flowId !== flowId) {
        throw new Error("Release snapshot not found for this flow.");
      }

      return tx.chatbotFlow.update({
        where: { id: flowId },
        data: {
          graphData: snapshot.graphData as any,
          channelIds: snapshot.channelIds || [],
        },
        include: {
          createdBy: {
            select: { id: true, name: true, username: true },
          },
        },
      });
    });
  },

  async findSnapshotsByFlowId(flowId: string) {
    return prisma.chatbotFlowSnapshot.findMany({
      where: { flowId },
      orderBy: { version: "desc" },
      include: {
        releasedBy: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  async delete(id: string) {
    const existing = await prisma.chatbotFlow.findUnique({ where: { id } });
    if (existing?.isActive) {
      throw new Error("Cannot delete the currently active published flow.");
    }
    return prisma.chatbotFlow.delete({ where: { id } });
  },
};

