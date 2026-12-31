import { PERMISSIONS } from "./constants";

export const SETTINGS_TABS = ["users", "roles"] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export const SETTINGS_TAB_PERMISSIONS: Record<SettingsTab, readonly string[]> = {
  users: [PERMISSIONS.USERS_READ, PERMISSIONS.USERS_MANAGE],
  roles: [PERMISSIONS.ROLES_MANAGE],
};

export const ROUTE_PERMISSIONS = {
  dashboard: [] as readonly string[],
  chat: [PERMISSIONS.CHAT_READ, PERMISSIONS.CHAT_SEND],
  shortLinks: [
    PERMISSIONS.SHORT_LINKS_READ,
    PERMISSIONS.SHORT_LINKS_READ_ALL,
    PERMISSIONS.SHORT_LINKS_MANAGE,
    PERMISSIONS.SHORT_LINKS_DELETE,
  ],
  shareFiles: [
    PERMISSIONS.SHARE_FILES_READ,
    PERMISSIONS.SHARE_FILES_READ_ALL,
    PERMISSIONS.SHARE_FILES_MANAGE,
    PERMISSIONS.SHARE_FILES_DELETE,
  ],
  settings: Array.from(
    new Set(Object.values(SETTINGS_TAB_PERMISSIONS).flat())
  ),
} as const;

export function hasAnyPerm(
  userPermissions: readonly string[],
  required: readonly string[]
): boolean {
  if (required.length === 0) return true;
  return required.some((perm) => userPermissions.includes(perm));
}

export function getAllowedSettingsTabs(
  userPermissions: readonly string[]
): SettingsTab[] {
  return SETTINGS_TABS.filter((tab) =>
    hasAnyPerm(userPermissions, SETTINGS_TAB_PERMISSIONS[tab])
  );
}
