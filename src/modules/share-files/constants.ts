export const RESERVED_FILE_SLUGS = [
  "up",
  "files",
  "api",
  "f",
  "s",
  "login",
  "settings",
  "chat",
  "short-links",
  "share-files",
] as const;

export const FILE_SLUG_REGEX = /^[a-z0-9-]+$/;
export const MAX_SHARE_FILE_SIZE = 25 * 1024 * 1024; // 25 MB
