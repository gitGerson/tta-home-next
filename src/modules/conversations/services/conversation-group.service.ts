import { prisma } from "@/lib/prisma";
import { assertSessionActor, type SessionActorContext } from "./session-access";
import type {
  ConversationGroupColor,
  ConversationGroupDTO,
  ConversationGroupStateDTO,
} from "../types";
import type { AssignConversationGroupInput } from "../schemas/conversation.schema";

export const conversationGroupService = {
  async listUserGroups(userId: number): Promise<ConversationGroupStateDTO> {
    const [groups, items] = await Promise.all([
      prisma.conversationGroup.findMany({
        where: { userId },
        orderBy: [{ createdAt: "asc" }],
        include: {
          _count: { select: { items: true } },
        },
      }),
      prisma.conversationGroupItem.findMany({
        where: { userId },
        select: { sessionId: true, groupId: true },
      }),
    ]);

    const assignments: Record<string, string> = {};
    for (const item of items) {
      assignments[item.sessionId] = item.groupId;
    }

    const groupDTOs: ConversationGroupDTO[] = groups.map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color as ConversationGroupColor,
      count: g._count.items,
      createdAt: g.createdAt.toISOString(),
    }));

    return { groups: groupDTOs, assignments };
  },

  async assignSessionToGroup(
    input: AssignConversationGroupInput,
    ctx: SessionActorContext
  ): Promise<ConversationGroupStateDTO> {
    const session = await prisma.conversationSession.findUnique({
      where: { id: input.sessionId },
      select: { id: true, assignedAgentId: true },
    });
    if (!session) {
      throw new Error("Conversation session not found.");
    }

    assertSessionActor({ session, ctx, mode: "view" });

    if (input.mode === "remove") {
      await prisma.conversationGroupItem.deleteMany({
        where: { userId: ctx.userId, sessionId: input.sessionId },
      });
      return this.listUserGroups(ctx.userId);
    }

    if (input.mode === "existing") {
      const targetGroup = await prisma.conversationGroup.findFirst({
        where: { id: input.groupId, userId: ctx.userId },
        select: { id: true },
      });
      if (!targetGroup) {
        throw new Error("Selected group was not found.");
      }

      await prisma.conversationGroupItem.upsert({
        where: {
          userId_sessionId: {
            userId: ctx.userId,
            sessionId: input.sessionId,
          },
        },
        update: { groupId: targetGroup.id },
        create: {
          userId: ctx.userId,
          groupId: targetGroup.id,
          sessionId: input.sessionId,
        },
      });

      return this.listUserGroups(ctx.userId);
    }

    // mode === "create"
    const cleanName = input.name.trim();
    const duplicate = await prisma.conversationGroup.findUnique({
      where: {
        userId_name: {
          userId: ctx.userId,
          name: cleanName,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new Error(`A group named "${cleanName}" already exists.`);
    }

    await prisma.$transaction(async (tx) => {
      const created = await tx.conversationGroup.create({
        data: {
          userId: ctx.userId,
          name: cleanName,
          color: input.color,
        },
      });

      await tx.conversationGroupItem.upsert({
        where: {
          userId_sessionId: {
            userId: ctx.userId,
            sessionId: input.sessionId,
          },
        },
        update: { groupId: created.id },
        create: {
          userId: ctx.userId,
          groupId: created.id,
          sessionId: input.sessionId,
        },
      });
    });

    return this.listUserGroups(ctx.userId);
  },
};
