import { env } from "@/lib/env";

export interface LdapConnectionConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  baseDn: string;
  timeout: number; // in seconds
  useSsl: boolean;
  useTls: boolean;
  useSasl: boolean;
  rejectUnauthorized?: boolean;
}

export interface LdapConfig {
  default: string;
  logging: boolean;
  cache: boolean;
  connections: {
    default: LdapConnectionConfig;
    [key: string]: unknown;
  };
}

export const ldapConfig: LdapConfig = {
  default: env.LDAP_CONNECTION || "default",
  logging: env.LDAP_LOGGING,
  cache: env.LDAP_CACHE,
  connections: {
    default: {
      host: env.LDAP_HOST || "127.0.0.1",
      port: env.LDAP_PORT || 389,
      username: env.LDAP_USERNAME || "",
      password: env.LDAP_PASSWORD || "",
      baseDn: env.LDAP_BASE_DN || "dc=local,dc=com",
      timeout: env.LDAP_TIMEOUT || 5,
      useSsl: env.LDAP_SSL,
      useTls: env.LDAP_TLS,
      useSasl: env.LDAP_SASL,
      rejectUnauthorized: env.LDAP_REJECT_UNAUTHORIZED,
    },
  },
};

export function getLdapConnection(name?: string): LdapConnectionConfig {
  const connName = name || ldapConfig.default;
  const conn = ldapConfig.connections[connName] as LdapConnectionConfig | undefined;
  if (!conn) {
    return ldapConfig.connections.default;
  }
  return conn;
}

export function getLdapUrl(name?: string): string {
  const conn = getLdapConnection(name);
  const protocol = conn.useSsl ? "ldaps" : "ldap";
  return `${protocol}://${conn.host}:${conn.port}`;
}

export default ldapConfig;

