export const ROLES = {
  SUPER_ADMIN: "super_admin",
  STAFF: "staff",
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  // Users Management
  USERS_READ: "users.read",
  USERS_MANAGE: "users.manage",

  // Roles & Access Control
  ROLES_MANAGE: "roles.manage",

  // Internal 1-on-1 Chat
  CHAT_READ: "chat.read",
  CHAT_SEND: "chat.send",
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

  // Chat
  {
    name: PERMISSIONS.CHAT_READ,
    description: "View internal 1-on-1 chat conversations and messages",
  },
  {
    name: PERMISSIONS.CHAT_SEND,
    description: "Send messages and attachments in internal 1-on-1 chats",
  },
];

export const INITIAL_ROLES = [
  {
    name: ROLES.SUPER_ADMIN,
    description: "Full access to system administration",
    permissions: Object.values(PERMISSIONS),
  },
  {
    name: ROLES.STAFF,
    description: "Default internal staff role with 1-on-1 chat access",
    permissions: [PERMISSIONS.CHAT_READ, PERMISSIONS.CHAT_SEND],
  },
];
