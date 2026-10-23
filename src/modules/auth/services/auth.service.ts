import { userRepository } from "@/modules/auth/repositories/user.repository";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { authenticateLdapUser } from "@/lib/ldap";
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

export const authService = {
  /**
   * Authenticate a user with LDAP and synchronize with local store/database.
   * Flow:
   * 1. Try to authenticate against LDAP directory.
   * 2. If valid, sync user record into DB.
   * 3. If LDAP fails or is unreachable, fallback to checking local database credentials.
   */
  async authenticate(input: LoginInput): Promise<UserDTO> {
    try {
      const ldapUser = await authenticateLdapUser({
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

      return toUserDTO(user);
    } catch {
      const localUser = await userRepository.findByUsername(input.username);
      if (localUser && localUser.password) {
        const isValid = await verifyPassword(input.password, localUser.password);
        if (isValid) {
          return toUserDTO(localUser);
        }
      }

      throw new Error("Invalid username or password");
    }
  },

  async getUserById(id: number): Promise<UserDTO | null> {
    const user = await userRepository.findById(id);
    if (!user) return null;
    return toUserDTO(user);
  },
};

