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

  // Short Links
  SHORT_LINKS_READ: "short_links.read",
  SHORT_LINKS_READ_ALL: "short_links.read_all",
  SHORT_LINKS_MANAGE: "short_links.manage",
  SHORT_LINKS_DELETE: "short_links.delete",

  // Share Files
  SHARE_FILES_READ: "share_files.read",
  SHARE_FILES_READ_ALL: "share_files.read_all",
  SHARE_FILES_MANAGE: "share_files.manage",
  SHARE_FILES_DELETE: "share_files.delete",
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

  // Short Links
  {
    name: PERMISSIONS.SHORT_LINKS_READ,
    description: "View own short links and download QR codes",
  },
  {
    name: PERMISSIONS.SHORT_LINKS_READ_ALL,
    description: "View and manage all users' short links",
  },
  {
    name: PERMISSIONS.SHORT_LINKS_MANAGE,
    description: "Create, edit, and toggle active status of short links",
  },
  {
    name: PERMISSIONS.SHORT_LINKS_DELETE,
    description: "Soft-delete, restore, and permanently delete short links",
  },

  // Share Files
  {
    name: PERMISSIONS.SHARE_FILES_READ,
    description: "View own shared files and download QR codes",
  },
  {
    name: PERMISSIONS.SHARE_FILES_READ_ALL,
    description: "View and manage all users' shared files",
  },
  {
    name: PERMISSIONS.SHARE_FILES_MANAGE,
    description: "Upload, edit, and toggle active status of shared files",
  },
  {
    name: PERMISSIONS.SHARE_FILES_DELETE,
    description: "Soft-delete, restore, and permanently delete shared files",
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
