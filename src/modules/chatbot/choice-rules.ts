/**
 * Rules for customers (re)choosing an option from a chatbot menu (button / list).
 *
 * A customer may pick again from any menu sent in the current session — which
 * rewinds the flow to that menu and runs the new branch — until an agent has
 * replied in the session. Finished sessions are always locked.
 */

export const CHOICE_LOCKED_MESSAGE = "Pilihan tidak bisa diubah karena agen sudah membalas.";
export const CHOICE_INVALID_MESSAGE = "Pilihan tidak valid atau sudah tidak tersedia.";

export class CustomerChoiceError extends Error {
  constructor(
    readonly code: "CHOICE_LOCKED" | "CHOICE_INVALID",
    message: string
  ) {
    super(message);
    this.name = "CustomerChoiceError";
  }
}

export function canCustomerChangeChoice(params: {
  status: string;
  agentMessageCount: number;
}): boolean {
  if (params.status === "BOT" || params.status === "QUEUED") return true;
  // Assigned but the agent has not replied yet
  if (params.status === "ACTIVE") return params.agentMessageCount === 0;
  return false; // RESOLVED / CLOSED
}

type MenuOption = { id: string; label: string };

function asOptions(value: unknown): MenuOption[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (o): o is MenuOption =>
      Boolean(o) && typeof (o as MenuOption).id === "string" && typeof (o as MenuOption).label === "string"
  );
}

/**
 * Find the chosen option among the menus the bot actually sent in this session.
 * Returns null for a menu/option that was never shown (forged or from another session).
 */
export function findPromptOption(
  botMessages: Array<{ metadata: unknown }>,
  sourceNodeId: string,
  handleId: string | undefined
): MenuOption | null {
  if (!handleId) return null;
  for (const msg of botMessages) {
    const meta = msg.metadata as Record<string, unknown> | null;
    if (!meta || meta.nodeId !== sourceNodeId) continue;
    const option = [...asOptions(meta.buttons), ...asOptions(meta.listItems)].find(
      (o) => o.id === handleId
    );
    if (option) return option;
  }
  return null;
}
