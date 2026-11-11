import assert from "node:assert/strict";
import { test, afterEach, after } from "node:test";
import {
  canCustomerChangeChoice,
  CustomerChoiceError,
  findPromptOption,
} from "../src/modules/chatbot/choice-rules";
import { conversationService } from "../src/modules/conversations/services/conversation.service";
import { conversationRepository } from "../src/modules/conversations/repositories/conversation.repository";
import { chatbotRuntimeService } from "../src/modules/chatbot/services/chatbot-runtime.service";
import { tncService, DEFAULT_TNC_CONFIG } from "../src/modules/conversations/services/tnc.service";
import { mediaAccessService } from "../src/modules/conversations/services/media-access.service";
import { cacheRedis } from "../src/infrastructure/redis/client";
import { prisma } from "../src/lib/prisma";

const restores: Array<() => void> = [];
function stub<T extends object, K extends keyof T>(obj: T, key: K, impl: unknown) {
  const original = obj[key];
  (obj as Record<K, unknown>)[key] = impl;
  restores.push(() => {
    (obj as Record<K, unknown>)[key] = original;
  });
}
afterEach(() => {
  while (restores.length) restores.pop()!();
});
after(async () => {
  cacheRedis.disconnect();
  await prisma.$disconnect();
});

const MENU = {
  metadata: {
    nodeId: "menu-1",
    flowId: "flow-1",
    buttons: [
      { id: "btn-a", label: "Culinary" },
      { id: "btn-b", label: "Product" },
    ],
  },
};

// -----------------------------------------------------------------------------
// Pure rules
// -----------------------------------------------------------------------------
test("canCustomerChangeChoice: open until the agent replies, locked when done", () => {
  assert.equal(canCustomerChangeChoice({ status: "BOT", agentMessageCount: 0 }), true);
  assert.equal(canCustomerChangeChoice({ status: "QUEUED", agentMessageCount: 0 }), true);
  assert.equal(canCustomerChangeChoice({ status: "ACTIVE", agentMessageCount: 0 }), true);
  assert.equal(canCustomerChangeChoice({ status: "ACTIVE", agentMessageCount: 1 }), false);
  assert.equal(canCustomerChangeChoice({ status: "RESOLVED", agentMessageCount: 0 }), false);
  assert.equal(canCustomerChangeChoice({ status: "CLOSED", agentMessageCount: 0 }), false);
});

test("findPromptOption: only options of menus the bot sent are accepted", () => {
  assert.deepEqual(findPromptOption([MENU], "menu-1", "btn-b"), { id: "btn-b", label: "Product" });
  assert.equal(findPromptOption([MENU], "menu-1", "btn-x"), null, "unknown option");
  assert.equal(findPromptOption([MENU], "menu-other", "btn-a"), null, "menu never sent");
  assert.equal(findPromptOption([MENU], "menu-1", undefined), null);
  const list = { metadata: { nodeId: "list-1", listItems: [{ id: "li-1", label: "Satu" }] } };
  assert.deepEqual(findPromptOption([MENU, list], "list-1", "li-1"), { id: "li-1", label: "Satu" });
});

// -----------------------------------------------------------------------------
// sendCustomerMessage choice handling
// -----------------------------------------------------------------------------
function setup(opts: {
  status: string;
  currentFlowNodeId: string;
  assignedAgentId?: number | null;
  agentMessages?: number;
  lastCustomerMeta?: Record<string, unknown> | null;
}) {
  const calls = {
    rewound: 0,
    created: [] as Array<{ senderType: string; content: string }>,
    choices: 0,
  };
  stub(cacheRedis, "multi", () => ({
    set() { return this; },
    incr() { return this; },
    ttl() { return this; },
    exec: async () => [[null, "OK"], [null, 1], [null, 60]],
  }));
  // Realtime publishing goes nowhere in tests
  stub(cacheRedis, "status", "ready");
  stub(cacheRedis, "publish", async () => 1);
  stub(tncService, "getTncConfig", async () => ({ ...DEFAULT_TNC_CONFIG, isActive: false }));
  stub(mediaAccessService, "verifyCustomerAttachments", async () => []);
  const session = {
    id: "session-1",
    status: opts.status,
    createdAt: new Date(),
    assignedAgentId: opts.assignedAgentId ?? null,
    currentFlowNodeId: opts.currentFlowNodeId,
    serviceCategory: "KULINER",
  };
  stub(conversationRepository, "findRoomByToken", async () => ({
    id: "room-1",
    customerIdentityId: "cust-1",
    customerIdentity: { hasAcceptedConsent: true, consentAcceptedAt: new Date(), name: null, phoneNumber: null },
    sessions: [session],
  }));
  stub(prisma.message, "findFirst", async (args: { where: { senderType?: string } }) =>
    args?.where?.senderType === "CUSTOMER"
      ? opts.lastCustomerMeta === undefined
        ? null
        : { metadata: opts.lastCustomerMeta }
      : { createdAt: new Date() }
  );
  stub(prisma.message, "findMany", async () => [MENU]);
  stub(prisma.message, "count", async () => opts.agentMessages ?? 0);
  stub(chatbotRuntimeService, "rewindSessionForChoice", async () => {
    calls.rewound += 1;
    return { previousAgentId: opts.assignedAgentId ?? null };
  });
  stub(chatbotRuntimeService, "handleCustomerChoice", async () => {
    calls.choices += 1;
    return null;
  });
  stub(conversationRepository, "createMessage", async (data: { senderType: string; content: string }) => {
    calls.created.push({ senderType: data.senderType, content: data.content });
    return {
      id: `m${calls.created.length}`,
      sessionId: "session-1",
      senderType: data.senderType,
      senderId: null,
      content: data.content,
      mediaUrl: null,
      metadata: null,
      readAt: null,
      createdAt: new Date(),
    };
  });
  return calls;
}

function pick(handleId: string, sourceNodeId = "menu-1") {
  return conversationService.sendCustomerMessage({
    token: "t".repeat(32),
    content: handleId === "btn-a" ? "Culinary" : "Product",
    metadata: { sourceNodeId, handleId, flowId: "forged-flow" },
  });
}

test("A forged menu/option is rejected", async () => {
  const calls = setup({ status: "BOT", currentFlowNodeId: "menu-1" });
  await assert.rejects(pick("btn-a", "menu-forged"), (e: CustomerChoiceError) => e.code === "CHOICE_INVALID");
  assert.equal(calls.created.length, 0);
});

test("Switching while queued rewinds, adds the pill and runs the new branch", async () => {
  const calls = setup({
    status: "QUEUED",
    currentFlowNodeId: "assign-node",
    lastCustomerMeta: { sourceNodeId: "menu-1", handleId: "btn-a" },
  });
  await pick("btn-b");
  assert.equal(calls.rewound, 1);
  assert.deepEqual(
    calls.created.map((c) => c.senderType),
    ["CUSTOMER", "SYSTEM"]
  );
  assert.match(calls.created[1].content, /mengubah pilihan menjadi 'Product'/);
  assert.equal(calls.choices, 1);
});

test("Switching while assigned but before the agent replies is allowed", async () => {
  const calls = setup({ status: "ACTIVE", currentFlowNodeId: "assign-node", assignedAgentId: 7, agentMessages: 0 });
  await pick("btn-b");
  assert.equal(calls.rewound, 1);
});

test("After the agent replied, choices are locked", async () => {
  const calls = setup({ status: "ACTIVE", currentFlowNodeId: "assign-node", assignedAgentId: 7, agentMessages: 1 });
  await assert.rejects(pick("btn-b"), (e: CustomerChoiceError) => e.code === "CHOICE_LOCKED");
  assert.equal(calls.rewound, 0);
  assert.equal(calls.created.length, 0);
});

test("Answering the current menu is a normal step, not a rewind", async () => {
  const calls = setup({ status: "BOT", currentFlowNodeId: "menu-1" });
  await pick("btn-a");
  assert.equal(calls.rewound, 0);
  assert.deepEqual(calls.created.map((c) => c.senderType), ["CUSTOMER"]);
  assert.equal(calls.choices, 1);
});

test("A double tap of the same option does not rewind twice", async () => {
  const calls = setup({
    status: "BOT",
    currentFlowNodeId: "node-after-b",
    lastCustomerMeta: { sourceNodeId: "menu-1", handleId: "btn-b" },
  });
  await assert.rejects(pick("btn-b"), (e: CustomerChoiceError) => e.code === "CHOICE_INVALID");
  assert.equal(calls.rewound, 0);
});

test("rewindSessionForChoice re-checks under the row lock (agent reply wins)", async () => {
  const tx = {
    $queryRaw: async () => [],
    conversationSession: {
      findUnique: async () => ({ status: "ACTIVE", assignedAgentId: 7 }),
      update: async () => {
        throw new Error("must not update");
      },
    },
    message: { count: async () => 1 },
  };
  stub(prisma, "$transaction", async (fn: (t: typeof tx) => unknown) => fn(tx));
  await assert.rejects(
    chatbotRuntimeService.rewindSessionForChoice("session-1", "menu-1"),
    (e: CustomerChoiceError) => e.code === "CHOICE_LOCKED"
  );
});

test("rewindSessionForChoice clears queue/assignment and returns the removed agent", async () => {
  let updateData: Record<string, unknown> | null = null;
  const tx = {
    $queryRaw: async () => [],
    conversationSession: {
      findUnique: async () => ({ status: "ACTIVE", assignedAgentId: 7 }),
      update: async (args: { data: Record<string, unknown> }) => {
        updateData = args.data;
      },
    },
    message: { count: async () => 0 },
  };
  stub(prisma, "$transaction", async (fn: (t: typeof tx) => unknown) => fn(tx));
  const res = await chatbotRuntimeService.rewindSessionForChoice("session-1", "menu-1");
  assert.deepEqual(res, { previousAgentId: 7 });
  assert.deepEqual(updateData, {
    status: "BOT",
    assignedAgentId: null,
    serviceCategory: null,
    currentFlowNodeId: "menu-1",
  });
});
