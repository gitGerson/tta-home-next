import { userRepository } from "@/modules/auth/repositories/user.repository";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { authenticateLdapUser, LdapUnavailableError } from "@/lib/ldap";
import type { LoginInput } from "@/modules/auth/schemas/auth.schema";
import type { UserDTO } from "@/modules/auth/types";
import type { User } from "@prisma/client";

function toUserDTO(user: User): UserDTO {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    phone: user.phone,
    profilePicture: user.profilePicture,
    guid: user.guid,
    domain: user.domain,
    createdAt: user.createdAt,
  };
}

const INVALID_CREDENTIALS = "Invalid username or password";

/** Indirection so tests can stub the directory call. */
export const authDeps = {
  authenticateLdapUser,
};

/**
 * A user record synced from the LDAP directory (has the directory entryUUID).
 * `domain` is NOT used: seeded local accounts (e.g. the default `admin`) also
 * carry `domain: "default"` and must keep working while LDAP is reachable.
 */
function isDirectoryUser(user: Pick<User, "guid">): boolean {
  return Boolean(user.guid);
}

export interface AuthenticatedUser {
  user: UserDTO;
  /** Current users.token_version, embedded in the session JWT. */
  tokenVersion: number;
}

function toAuthenticated(user: User): AuthenticatedUser {
  // Disabled accounts get the same generic message (no account enumeration)
  if (!user.isActive) {
    throw new Error(INVALID_CREDENTIALS);
  }
  return { user: toUserDTO(user), tokenVersion: user.tokenVersion };
}

export const authService = {
  /**
   * Authenticate a user with LDAP and synchronize with local store/database.
   * Flow:
   * 1. Try to authenticate against LDAP directory; on success sync the user.
   * 2. Local password fallback is allowed only when:
   *    - LDAP is unreachable (LdapUnavailableError), or
   *    - the account is local-only (never synced from LDAP).
   *    If LDAP explicitly rejects a directory user, the cached hash is NOT used,
   *    so users removed or re-passworded in LDAP cannot sign in with old secrets.
   * 3. Disabled accounts (`isActive = false`) are always rejected.
   */
  async authenticate(input: LoginInput): Promise<AuthenticatedUser> {
    let ldapUnavailable = false;
    try {
      const ldapUser = await authDeps.authenticateLdapUser({
        username: input.username,
        password: input.password,
      });

      const hashedPassword = await hashPassword(input.password);

      const user = await userRepository.syncLdapUser({
        username: ldapUser.uid,
        password: hashedPassword,
        name: ldapUser.name,
        email: ldapUser.email,
        phone: ldapUser.phone,
        guid: ldapUser.guid,
        domain: ldapUser.domain,
      });

      return toAuthenticated(user);
    } catch (error) {
      if (error instanceof LdapUnavailableError) {
        ldapUnavailable = true;
      } else if (error instanceof Error && error.message === INVALID_CREDENTIALS) {
        ldapUnavailable = false;
      } else {
        // Unexpected directory error: treat like an outage for availability
        ldapUnavailable = true;
      }
    }

    const localUser = await userRepository.findByUsername(input.username);
    if (!localUser || !localUser.password) {
      throw new Error(INVALID_CREDENTIALS);
    }
    if (!ldapUnavailable && isDirectoryUser(localUser)) {
      // Directory said no: never fall back to the cached hash
      throw new Error(INVALID_CREDENTIALS);
    }

    const isValid = await verifyPassword(input.password, localUser.password);
    if (!isValid) {
      throw new Error(INVALID_CREDENTIALS);
    }
    return toAuthenticated(localUser);
  },

  async getUserById(id: number): Promise<UserDTO | null> {
    const user = await userRepository.findById(id);
    if (!user) return null;
    return toUserDTO(user);
  },
};

