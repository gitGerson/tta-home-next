export const ROLES = {
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  AGENT_PRODUK: "agent_produk",
  AGENT_KULINER: "agent_kuliner",
} as const;

export type RoleKey = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  // Conversations & Live Chat
  CONVERSATIONS_READ: "conversations.read",
  CONVERSATIONS_READ_ALL: "conversations.read_all",
  CONVERSATIONS_REPLY: "conversations.reply",
  CONVERSATIONS_TRANSFER: "conversations.transfer",
  CONVERSATIONS_RESOLVE: "conversations.resolve",

  // Chatbot & Flow Builder
  CHATBOT_READ: "chatbot.read",
  CHATBOT_MANAGE: "chatbot.manage",
  CHATBOT_PUBLISH: "chatbot.publish",

  // Office Hours
  OFFICE_HOURS_READ: "office_hours.read",
  OFFICE_HOURS_MANAGE: "office_hours.manage",

  // Canned Responses
  CANNED_RESPONSES_READ: "canned_responses.read",
  CANNED_RESPONSES_MANAGE: "canned_responses.manage",

  // Custom Form Builder
  FORMS_READ: "forms.read",
  FORMS_MANAGE: "forms.manage",

  // Tickets
  TICKETS_READ: "tickets.read",
  TICKETS_MANAGE: "tickets.manage",
  TICKETS_ESCALATE: "tickets.escalate",

  // Work Orders (HOME Integration)
  WORK_ORDERS_READ: "work_orders.read",
  WORK_ORDERS_RETRY: "work_orders.retry",

  // Users & Access Control
  USERS_READ: "users.read",
  USERS_MANAGE: "users.manage",
  ROLES_MANAGE: "roles.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const INITIAL_PERMISSIONS: { name: string; description: string }[] = [
  // Conversations
  {
    name: PERMISSIONS.CONVERSATIONS_READ,
    description: "View assigned customer live chat conversations",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_READ_ALL,
    description: "View all conversations across all specializations",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_REPLY,
    description: "Send live chat messages and attachments to customers",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_TRANSFER,
    description: "Transfer live chat conversations to other agents or specializations",
  },
  {
    name: PERMISSIONS.CONVERSATIONS_RESOLVE,
    description: "Resolve live conversations and synchronize with Qontak Resolve Room",
  },

  // Chatbot
  {
    name: PERMISSIONS.CHATBOT_READ,
    description: "View chatbot flow canvas and interactive simulation",
  },
  {
    name: PERMISSIONS.CHATBOT_MANAGE,
    description: "Create, edit, and validate chatbot nodes and edges",
  },
  {
    name: PERMISSIONS.CHATBOT_PUBLISH,
    description: "Publish draft chatbot flows to active production",
  },

  // Office Hours
  {
    name: PERMISSIONS.OFFICE_HOURS_READ,
    description: "View office hours configuration schedules",
  },
  {
    name: PERMISSIONS.OFFICE_HOURS_MANAGE,
    description: "Configure centralized operating hours and outside-hours behavior",
  },

  // Canned Responses
  {
    name: PERMISSIONS.CANNED_RESPONSES_READ,
    description: "View available canned responses and shortcuts",
  },
  {
    name: PERMISSIONS.CANNED_RESPONSES_MANAGE,
    description: "Create, edit, categorize, and deactivate canned responses",
  },

  // Forms
  {
    name: PERMISSIONS.FORMS_READ,
    description: "View customer form templates and submissions",
  },
  {
    name: PERMISSIONS.FORMS_MANAGE,
    description: "Create, edit, and configure custom dynamic form templates",
  },

  // Tickets
  {
    name: PERMISSIONS.TICKETS_READ,
    description: "View tickets and linked evidence",
  },
  {
    name: PERMISSIONS.TICKETS_MANAGE,
    description: "Update ticket status and customer complaint responses",
  },
  {
    name: PERMISSIONS.TICKETS_ESCALATE,
    description: "Escalate complaint tickets to HOME Work Orders",
  },

  // Work Orders
  {
    name: PERMISSIONS.WORK_ORDERS_READ,
    description: "View HOME Work Order synchronization history and PIC status",
  },
  {
    name: PERMISSIONS.WORK_ORDERS_RETRY,
    description: "Manually re-transmit failed HOME Work Order payloads",
  },

  // Users & Roles
  {
    name: PERMISSIONS.USERS_READ,
    description: "View internal user directory and roles",
  },
  {
    name: PERMISSIONS.USERS_MANAGE,
    description: "Manage internal users and assign roles",
  },
  {
    name: PERMISSIONS.ROLES_MANAGE,
    description: "Create and configure access roles and permission mappings",
  },
];

export const INITIAL_ROLES = [
  {
    name: ROLES.SUPER_ADMIN,
    description: "Full access to all CRM operations, chatbot builder, and system administration",
    permissions: Object.values(PERMISSIONS),
  },
  {
    name: ROLES.ADMIN,
    description: "Supervisor with complete oversight over chatbot flows, forms, office hours, canned responses, and tickets",
    permissions: [
      PERMISSIONS.CONVERSATIONS_READ,
      PERMISSIONS.CONVERSATIONS_READ_ALL,
      PERMISSIONS.CONVERSATIONS_REPLY,
      PERMISSIONS.CONVERSATIONS_TRANSFER,
      PERMISSIONS.CONVERSATIONS_RESOLVE,
      PERMISSIONS.CHATBOT_READ,
      PERMISSIONS.CHATBOT_MANAGE,
      PERMISSIONS.CHATBOT_PUBLISH,
      PERMISSIONS.OFFICE_HOURS_READ,
      PERMISSIONS.OFFICE_HOURS_MANAGE,
      PERMISSIONS.CANNED_RESPONSES_READ,
      PERMISSIONS.CANNED_RESPONSES_MANAGE,
      PERMISSIONS.FORMS_READ,
      PERMISSIONS.FORMS_MANAGE,
      PERMISSIONS.TICKETS_READ,
      PERMISSIONS.TICKETS_MANAGE,
      PERMISSIONS.TICKETS_ESCALATE,
      PERMISSIONS.WORK_ORDERS_READ,
      PERMISSIONS.WORK_ORDERS_RETRY,
      PERMISSIONS.USERS_READ,
      PERMISSIONS.USERS_MANAGE,
      PERMISSIONS.ROLES_MANAGE,
    ],
  },
  {
    name: ROLES.AGENT_PRODUK,
    description: "Customer Care Agent specializing in Produk inquiries, complaint intake, and factory escalations",
    permissions: [
      PERMISSIONS.CONVERSATIONS_READ,
      PERMISSIONS.CONVERSATIONS_REPLY,
      PERMISSIONS.CONVERSATIONS_TRANSFER,
      PERMISSIONS.CONVERSATIONS_RESOLVE,
      PERMISSIONS.CANNED_RESPONSES_READ,
      PERMISSIONS.FORMS_READ,
      PERMISSIONS.TICKETS_READ,
      PERMISSIONS.TICKETS_MANAGE,
      PERMISSIONS.TICKETS_ESCALATE,
      PERMISSIONS.WORK_ORDERS_READ,
    ],
  },
  {
    name: ROLES.AGENT_KULINER,
    description: "Customer Care Agent specializing in Kuliner / outlet inquiries, complaints, and restaurant escalations",
    permissions: [
      PERMISSIONS.CONVERSATIONS_READ,
      PERMISSIONS.CONVERSATIONS_REPLY,
      PERMISSIONS.CONVERSATIONS_TRANSFER,
      PERMISSIONS.CONVERSATIONS_RESOLVE,
      PERMISSIONS.CANNED_RESPONSES_READ,
      PERMISSIONS.FORMS_READ,
      PERMISSIONS.TICKETS_READ,
      PERMISSIONS.TICKETS_MANAGE,
      PERMISSIONS.TICKETS_ESCALATE,
      PERMISSIONS.WORK_ORDERS_READ,
    ],
  },
];

