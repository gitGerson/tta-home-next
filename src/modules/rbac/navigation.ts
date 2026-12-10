import { PERMISSIONS } from "./constants";

export const SETTINGS_TABS = [
  "users",
  "agents",
  "roles",
  "webhook",
  "canned-responses",
  "forms",
  "tnc",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export const SETTINGS_TAB_PERMISSIONS: Record<SettingsTab, readonly string[]> = {
  users: [PERMISSIONS.USERS_READ, PERMISSIONS.USERS_MANAGE],
  agents: [
    PERMISSIONS.AGENTS_READ,
    PERMISSIONS.AGENTS_MANAGE,
    PERMISSIONS.OFFICE_HOURS_MANAGE,
  ],
  roles: [PERMISSIONS.ROLES_MANAGE],
  webhook: [PERMISSIONS.WEBHOOK_MANAGE],
  "canned-responses": [
    PERMISSIONS.CANNED_RESPONSES_READ,
    PERMISSIONS.CANNED_RESPONSES_MANAGE,
  ],
  forms: [PERMISSIONS.FORMS_READ, PERMISSIONS.FORMS_MANAGE],
  tnc: [PERMISSIONS.TNC_MANAGE],
};

export const ROUTE_PERMISSIONS = {
  dashboard: [PERMISSIONS.REPORTS_READ],
  liveChat: [
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CONVERSATIONS_READ_ALL,
  ],
  chatbot: [
    PERMISSIONS.CHATBOT_READ,
    PERMISSIONS.CHATBOT_MANAGE,
    PERMISSIONS.CHATBOT_PUBLISH,
  ],
  tickets: [PERMISSIONS.TICKETS_READ, PERMISSIONS.TICKETS_MANAGE],
  settings: Array.from(
    new Set(Object.values(SETTINGS_TAB_PERMISSIONS).flat())
  ),
} as const;

export function hasAnyPerm(
  userPermissions: readonly string[],
  required: readonly string[]
): boolean {
  return required.some((perm) => userPermissions.includes(perm));
}

export function getAllowedSettingsTabs(
  userPermissions: readonly string[]
): SettingsTab[] {
  return SETTINGS_TABS.filter((tab) =>
    hasAnyPerm(userPermissions, SETTINGS_TAB_PERMISSIONS[tab])
  );
}
