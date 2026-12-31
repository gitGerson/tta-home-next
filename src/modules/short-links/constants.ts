export const RESERVED_SLUGS = [
  "up",
  "files",
  "api",
  "s",
  "login",
  "settings",
  "chat",
  "short-links",
] as const;

export const SLUG_REGEX = /^[a-z0-9-]+$/;
