export const ROLES = {
  SUPER_ADMIN: "super_admin",
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  // Users Management
  USERS_READ: "users.read",
  USERS_MANAGE: "users.manage",

  // Roles & Access Control
  ROLES_MANAGE: "roles.manage",

  // Webhook Integration
  WEBHOOK_MANAGE: "webhook.manage",

  // Live Chat & Conversations
  CONVERSATIONS_READ: "conversations.read",
  CONVERSATIONS_READ_ALL: "conversations.read_all",
  CONVERSATIONS_REPLY: "conversations.reply",
  CONVERSATIONS_RESOLVE: "conversations.resolve",

  // Canned Responses
  CANNED_RESPONSES_READ: "canned_responses.read",
  CANNED_RESPONSES_MANAGE: "canned_responses.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const INITIAL_PERMISSIONS: { name: string; description: string }[] = [
  // Users
  {
    name: PERMISSIONS.USERS_READ,
    description: "View internal user directory and roles",
  },
  {
    name: PERMISSIONS.USERS_MANAGE,
    description: "Manage internal users and assign roles",
  },

  // Roles
  {
    name: PERMISSIONS.ROLES_MANAGE,
    description: "Create and configure access roles and permission mappings",
  },

  // Webhook
  {
    name: PERMISSIONS.WEBHOOK_MANAGE,
    description: "Manage webhook integration, channel whitelist, and auto-reply settings",
  },

  // Conversations
  {
    name: PERMISSIONS.CONVERSATIONS_READ,
    description: "View assigned live chat conversations and message history",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_READ_ALL,
    description: "View all live chat conversations (including unassigned and other agents' chats)",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_REPLY,
    description: "Send messages and reply to customer sessions",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_RESOLVE,
    description: "Resolve active customer sessions",
  },

  // Canned Responses
  {
    name: PERMISSIONS.CANNED_RESPONSES_READ,
    description: "View and search canned response templates and shortcuts",
  },
  {
    name: PERMISSIONS.CANNED_RESPONSES_MANAGE,
    description: "Create, edit, toggle, and delete canned response templates",
  },
];

export const INITIAL_ROLES = [
  {
    name: ROLES.SUPER_ADMIN,
    description: "Full access to all CRM operations and system administration",
    permissions: Object.values(PERMISSIONS),
  },
];
