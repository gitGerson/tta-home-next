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

  // Forms Management
  FORMS_READ: "forms.read",
  FORMS_MANAGE: "forms.manage",

  // Tickets & Customer Complaints
  TICKETS_READ: "tickets.read",
  TICKETS_MANAGE: "tickets.manage",
  TICKETS_ASSIGN: "tickets.assign",

  // Chatbot & Flow Builder
  CHATBOT_READ: "chatbot.read",
  CHATBOT_MANAGE: "chatbot.manage",
  CHATBOT_PUBLISH: "chatbot.publish",

  // Agent Assignment & Work Schedules
  AGENTS_READ: "agents.read",
  AGENTS_MANAGE: "agents.manage",
  OFFICE_HOURS_MANAGE: "office_hours.manage",

  // Terms & Conditions / Privacy Policy Builder
  TNC_MANAGE: "tnc.manage",

  // HOME Work Orders Integration
  WORK_ORDERS_READ: "work_orders.read",
  WORK_ORDERS_MANAGE: "work_orders.manage",

  // Reporting & SLA Analytics
  REPORTS_READ: "reports.read",
  REPORTS_EXPORT: "reports.export",

  // Push Notifications & PWA Devices
  NOTIFICATIONS_MANAGE: "notifications.manage",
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

  // Forms
  {
    name: PERMISSIONS.FORMS_READ,
    description: "View form templates and dynamic field configurations",
  },
  {
    name: PERMISSIONS.FORMS_MANAGE,
    description: "Create, design, modify, toggle, and delete form templates",
  },

  // Tickets
  {
    name: PERMISSIONS.TICKETS_READ,
    description: "View customer complaint tickets, responses, and attachments",
  },
  {
    name: PERMISSIONS.TICKETS_MANAGE,
    description: "Update ticket status, add internal notes, and manage lifecycle",
  },
  {
    name: PERMISSIONS.TICKETS_ASSIGN,
    description: "Assign responsible agents to tickets",
  },

  // Chatbot
  {
    name: PERMISSIONS.CHATBOT_READ,
    description: "View visual chatbot flows and draft versions",
  },
  {
    name: PERMISSIONS.CHATBOT_MANAGE,
    description: "Create, edit, and design visual chatbot flows and nodes",
  },
  {
    name: PERMISSIONS.CHATBOT_PUBLISH,
    description: "Publish chatbot flows to live customer intake",
  },

  // Agents & Office Hours
  {
    name: PERMISSIONS.AGENTS_READ,
    description: "View agent directory, specializations, and working hours",
  },
  {
    name: PERMISSIONS.AGENTS_MANAGE,
    description: "Configure agent specializations and individual working schedules",
  },
  {
    name: PERMISSIONS.OFFICE_HOURS_MANAGE,
    description: "Manage general office hours and outside hours auto-response settings",
  },

  // T&C / Privacy Policy Builder
  {
    name: PERMISSIONS.TNC_MANAGE,
    description: "Manage customer Terms & Conditions (T&C) and Privacy Policy builder",
  },

  // HOME Work Orders
  {
    name: PERMISSIONS.WORK_ORDERS_READ,
    description: "View HOME work orders and escalation status",
  },
  {
    name: PERMISSIONS.WORK_ORDERS_MANAGE,
    description: "Escalate tickets and retry work orders to HOME system",
  },

  // Reporting & SLA Analytics
  {
    name: PERMISSIONS.REPORTS_READ,
    description: "View CRM dashboard metrics, SLA analytics, and agent workloads",
  },
  {
    name: PERMISSIONS.REPORTS_EXPORT,
    description: "Export complaint tickets and performance reports to CSV/Excel",
  },

  // Push Notifications & PWA Devices
  {
    name: PERMISSIONS.NOTIFICATIONS_MANAGE,
    description: "Manage device push notification registrations and test notifications",
  },
];

export const INITIAL_ROLES = [
  {
    name: ROLES.SUPER_ADMIN,
    description: "Full access to all CRM operations and system administration",
    permissions: Object.values(PERMISSIONS),
  },
];
