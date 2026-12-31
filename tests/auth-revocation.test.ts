import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import type { User } from "@prisma/client";
import { hashPassword, isSessionCurrent } from "../src/lib/auth";
import { LdapUnavailableError } from "../src/lib/ldap";
import { authDeps, authService } from "../src/modules/auth/services/auth.service";
import { userRepository as authUserRepository } from "../src/modules/auth/repositories/user.repository";
import { userService } from "../src/modules/users/services/user.service";
import { rbacRepository } from "../src/modules/rbac/repositories/rbac.repository";

// -----------------------------------------------------------------------------
// Stub helper
// -----------------------------------------------------------------------------
const restores: Array<() => void> = [];
function stub<T extends object, K extends keyof T>(obj: T, key: K, impl: unknown) {
  const original = obj[key];
  (obj as Record<K, unknown>)[key] = impl;
  restores.push(() => {
    (obj as Record<K, unknown>)[key] = original;
  });
}
afterEach(() => {
  while (restores.length) restores.pop()!();
});

// -----------------------------------------------------------------------------
// Session currency (revocation)
// -----------------------------------------------------------------------------
test("isSessionCurrent: active + matching version is valid", () => {
  assert.equal(isSessionCurrent({ userId: 1, username: "a", tv: 3 }, { isActive: true, tokenVersion: 3 }), true);
});

test("isSessionCurrent: legacy token without tv is valid while version is 0", () => {
  assert.equal(isSessionCurrent({ userId: 1, username: "a" }, { isActive: true, tokenVersion: 0 }), true);
  assert.equal(isSessionCurrent({ userId: 1, username: "a" }, { isActive: true, tokenVersion: 1 }), false);
});

test("isSessionCurrent: disabled, deleted or bumped accounts are rejected", () => {
  assert.equal(isSessionCurrent({ userId: 1, username: "a", tv: 0 }, { isActive: false, tokenVersion: 0 }), false);
  assert.equal(isSessionCurrent({ userId: 1, username: "a", tv: 0 }, null), false);
  assert.equal(isSessionCurrent({ userId: 1, username: "a", tv: 2 }, { isActive: true, tokenVersion: 3 }), false);
});

// -----------------------------------------------------------------------------
// Login: LDAP fallback rules + disabled accounts
// -----------------------------------------------------------------------------
async function makeUser(over: Partial<User>): Promise<User> {
  return {
    id: 7,
    username: "budi",
    password: await hashPassword("old-secret"),
    name: "Budi",
    displayName: null,
    email: "budi@tongtji.com",
    phone: null,
    profilePicture: null,
    guid: null,
    domain: null,
    isActive: true,
    tokenVersion: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  } as User;
}

test("Login: LDAP rejects a directory user -> cached local hash is NOT used", async () => {
  const user = await makeUser({ guid: "g-1", domain: "default" });
  stub(authDeps, "authenticateLdapUser", async () => {
    throw new Error("Invalid username or password");
  });
  stub(authUserRepository, "findByUsername", async () => user);
  await assert.rejects(authService.authenticate({ username: "budi", password: "old-secret" }), /Invalid/);
});

test("Login: LDAP unavailable -> local fallback works and returns token version", async () => {
  const user = await makeUser({ guid: "g-1", domain: "default" });
  stub(authDeps, "authenticateLdapUser", async () => {
    throw new LdapUnavailableError();
  });
  stub(authUserRepository, "findByUsername", async () => user);
  const res = await authService.authenticate({ username: "budi", password: "old-secret" });
  assert.equal(res.user.id, 7);
  assert.equal(res.tokenVersion, 2);
});

test("Login: local-only account may use local password when LDAP rejects", async () => {
  const user = await makeUser({ domain: "default" });
  stub(authDeps, "authenticateLdapUser", async () => {
    throw new Error("Invalid username or password");
  });
  stub(authUserRepository, "findByUsername", async () => user);
  const res = await authService.authenticate({ username: "budi", password: "old-secret" });
  assert.equal(res.user.username, "budi");
});

test("Login: disabled accounts are rejected on every path", async () => {
  const user = await makeUser({ isActive: false });
  stub(authDeps, "authenticateLdapUser", async () => {
    throw new LdapUnavailableError();
  });
  stub(authUserRepository, "findByUsername", async () => user);
  await assert.rejects(authService.authenticate({ username: "budi", password: "old-secret" }), /Invalid/);

  stub(authDeps, "authenticateLdapUser", async () => ({
    dn: "uid=budi", uid: "budi", name: "Budi", email: "budi@tongtji.com",
    phone: null, guid: "g-1", domain: "default", rawAttributes: {},
  }));
  stub(authUserRepository, "syncLdapUser", async () => ({ ...user, guid: "g-1", domain: "default" }));
  await assert.rejects(authService.authenticate({ username: "budi", password: "old-secret" }), /Invalid/);
});

// -----------------------------------------------------------------------------
// Account disable guards
// -----------------------------------------------------------------------------
function stubRoles(rolesByUser: Record<number, string[]>) {
  stub(rbacRepository, "getUserRoles", async (id: number) => rolesByUser[id] ?? []);
}

test("Disable: nobody can disable their own account", async () => {
  stubRoles({ 1: ["super_admin"] });
  await assert.rejects(userService.assertCanSetActive(1, 1, false), /own account/);
});

test("Disable: only super_admin may disable a super_admin", async () => {
  stubRoles({ 10: ["user_admin"], 1: ["super_admin"], 20: ["agent"] });
  await assert.rejects(userService.assertCanSetActive(10, 1, false), /super_admin/);
  await userService.assertCanSetActive(10, 20, false);
  await userService.assertCanSetActive(1, 10, false);
  await userService.assertCanSetActive(10, 1, true);
});

test("Sign out all devices: non-super_admin cannot target a super_admin", async () => {
  stubRoles({ 10: ["user_admin"], 1: ["super_admin"] });
  await assert.rejects(userService.revokeUserSessions(10, 1), /super_admin/);
});
