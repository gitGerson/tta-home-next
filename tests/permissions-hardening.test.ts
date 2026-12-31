import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { rbacService } from "../src/modules/rbac/services/rbac.service";
import { rbacRepository } from "../src/modules/rbac/repositories/rbac.repository";

// -----------------------------------------------------------------------------
// Helpers: temporarily stub repository methods (plain object literals)
// -----------------------------------------------------------------------------
type AnyFn = (...args: never[]) => unknown;
const restores: Array<() => void> = [];
function stub<T extends object, K extends keyof T>(obj: T, key: K, impl: T[K] & AnyFn) {
  const original = obj[key];
  obj[key] = impl;
  restores.push(() => {
    obj[key] = original;
  });
}
afterEach(() => {
  while (restores.length) restores.pop()!();
});

// -----------------------------------------------------------------------------
// RBAC delegation guard
// -----------------------------------------------------------------------------
function stubRoles(rolesByUser: Record<number, string[]>, roleNamesById: Record<number, string>) {
  stub(rbacRepository, "getUserRoles", (async (userId: number) => rolesByUser[userId] ?? []) as never);
  stub(rbacRepository, "getRoleNamesByIds", (async (ids: number[]) =>
    ids.map((id) => roleNamesById[id]).filter(Boolean)) as never);
}

test("RBAC: non-super_admin cannot change their own roles", async () => {
  stubRoles({ 10: ["user_admin"] }, { 2: "agent" });
  await assert.rejects(rbacService.assertCanAssignRoles(10, 10, [2]), /own roles/);
});

test("RBAC: non-super_admin cannot grant super_admin", async () => {
  stubRoles({ 10: ["user_admin"], 20: ["agent"] }, { 1: "super_admin", 2: "agent" });
  await assert.rejects(rbacService.assertCanAssignRoles(10, 20, [1, 2]), /super_admin/);
});

test("RBAC: non-super_admin cannot revoke super_admin from another user", async () => {
  stubRoles({ 10: ["user_admin"], 1: ["super_admin"] }, { 2: "agent" });
  await assert.rejects(rbacService.assertCanAssignRoles(10, 1, [2]), /super_admin/);
});

test("RBAC: non-super_admin may assign ordinary roles to others", async () => {
  stubRoles({ 10: ["user_admin"], 20: ["agent"] }, { 2: "agent", 3: "supervisor" });
  await rbacService.assertCanAssignRoles(10, 20, [2, 3]);
});

test("RBAC: super_admin may assign anything (zero-admin invariant enforced in transaction)", async () => {
  stubRoles({ 1: ["super_admin"], 20: ["agent"] }, { 1: "super_admin" });
  await rbacService.assertCanAssignRoles(1, 20, [1]);
  await rbacService.assertCanAssignRoles(1, 1, [1]);
});

test("RBAC: role editing — super_admin role and held roles are protected", async () => {
  stubRoles({ 10: ["roles_admin"], 1: ["super_admin"] }, {});
  await assert.rejects(rbacService.assertCanEditRole(10, "super_admin"), /super_admin/);
  await assert.rejects(rbacService.assertCanEditRole(10, "roles_admin"), /assigned to you/);
  await rbacService.assertCanEditRole(10, "agent");
  await rbacService.assertCanEditRole(1, "super_admin");
});
