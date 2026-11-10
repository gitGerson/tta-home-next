import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import type { User } from "@prisma/client";
import { getClientIp, PEER_IP_HEADER, UNKNOWN_CLIENT_IP } from "../src/infrastructure/redis/rate-limiter";
import { hashPassword, isSessionCurrent } from "../src/lib/auth";
import { LdapUnavailableError } from "../src/lib/ldap";
import { authDeps, authService } from "../src/modules/auth/services/auth.service";
import { userRepository as authUserRepository } from "../src/modules/auth/repositories/user.repository";
import { userService } from "../src/modules/users/services/user.service";
import { rbacRepository } from "../src/modules/rbac/repositories/rbac.repository";
import { cacheRedis } from "../src/infrastructure/redis/client";
import { publishConversationListChanged } from "../src/realtime/publisher";
import {
  AUTH_SESSION_REVOKED,
  SESSION_ACCESS_CHANGED,
  WS_CLOSE_SESSION_REVOKED,
  dispatchRealtimeEvent,
} from "../server/realtime-relay.mjs";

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
// 1. Client IP resolution
// -----------------------------------------------------------------------------
const h = (values: Record<string, string>) => new Headers(values);

test("getClientIp: spoofed X-Forwarded-For is ignored", () => {
  const ip = getClientIp(
    h({ [PEER_IP_HEADER]: "203.0.113.9", "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" })
  );
  // Peer is not a trusted proxy -> forwarded headers are not trusted at all
  assert.equal(ip, "203.0.113.9");
});

test("getClientIp: x-real-ip honoured only when peer is the trusted proxy", () => {
  const ip = getClientIp(
    h({ [PEER_IP_HEADER]: "127.0.0.1", "x-real-ip": "198.51.100.7", "x-forwarded-for": "1.2.3.4" })
  );
  assert.equal(ip, "198.51.100.7");
});

test("getClientIp: invalid forwarded value falls back to the peer", () => {
  const ip = getClientIp(h({ [PEER_IP_HEADER]: "::ffff:127.0.0.1", "x-real-ip": "not-an-ip" }));
  assert.equal(ip, "127.0.0.1");
});

test("getClientIp: missing peer header -> shared unknown bucket", () => {
  assert.equal(getClientIp(h({ "x-forwarded-for": "1.2.3.4" })), UNKNOWN_CLIENT_IP);
  assert.equal(getClientIp(null), UNKNOWN_CLIENT_IP);
});

// -----------------------------------------------------------------------------
// 2. Session currency (revocation)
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
// 3. Login: LDAP fallback rules + disabled accounts
// -----------------------------------------------------------------------------
async function makeUser(over: Partial<User>): Promise<User> {
  return {
    id: 7,
    username: "budi",
    password: await hashPassword("old-secret"),
    name: "Budi",
    email: "budi@tongtji.com",
    phone: null,
    profilePicture: null,
    guid: null,
    domain: null,
    specialization: null,
    workingHours: null,
    timezone: "Asia/Jakarta",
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
  // Seeded admin has domain "default" but no LDAP guid -> still local-only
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
// 4. Account disable guards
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
  // Enabling is never restricted by these guards
  await userService.assertCanSetActive(10, 1, true);
});

test("Sign out all devices: non-super_admin cannot target a super_admin", async () => {
  stubRoles({ 10: ["user_admin"], 1: ["super_admin"] });
  await assert.rejects(userService.revokeUserSessions(10, 1), /super_admin/);
});

// -----------------------------------------------------------------------------
// 5. Realtime relay
// -----------------------------------------------------------------------------
type FakeWs = {
  user: { userId: number } | null;
  userId: number | null;
  readyState: number;
  sent: string[];
  closedWith?: number;
  agentAccess?: unknown;
  send(data: string): void;
  close(code: number): void;
};
function fakeWs(userId: number | null): FakeWs {
  return {
    user: userId === null ? null : { userId },
    userId,
    readyState: 1,
    sent: [],
    send(data) {
      this.sent.push(data);
    },
    close(code) {
      this.closedWith = code;
    },
  };
}

test("Relay: access change drops the former assignee, keeps authorized agents and customers", async () => {
  const oldAssignee = fakeWs(5);
  const supervisor = fakeWs(9);
  const customer = fakeWs(null);
  const scope = "session:s1";
  const subs = new Map([[scope, new Set<FakeWs>([oldAssignee, supervisor, customer])]]);
  const removed: FakeWs[] = [];

  const result = await dispatchRealtimeEvent({
    event: { type: SESSION_ACCESS_CHANGED, scope, payload: { sessionId: "s1" } },
    topicSubscriptions: subs,
    clients: [oldAssignee, supervisor, customer],
    removeFromScope: (_s: string, ws: FakeWs) => {
      subs.get(scope)!.delete(ws);
      removed.push(ws);
    },
    authorize: async (ws: FakeWs) => ws.userId === 9,
  });

  assert.equal(result.revoked, 1);
  assert.deepEqual(removed, [oldAssignee]);
  assert.match(oldAssignee.sent[0], /"access_revoked"/);
  assert.equal(supervisor.sent.length, 0); // control event is never forwarded
  assert.equal(customer.sent.length, 0);
});

test("Relay: revoke closes every socket of the user only", async () => {
  const a1 = fakeWs(5);
  const a2 = fakeWs(5);
  const other = fakeWs(6);
  const result = await dispatchRealtimeEvent({
    event: { type: AUTH_SESSION_REVOKED, scope: "user:5", payload: { userId: 5 } },
    topicSubscriptions: new Map(),
    clients: [a1, a2, other],
    removeFromScope: () => {},
    authorize: async () => true,
  });
  assert.equal(result.closed, 2);
  assert.equal(a1.closedWith, WS_CLOSE_SESSION_REVOKED);
  assert.equal(a2.closedWith, WS_CLOSE_SESSION_REVOKED);
  assert.equal(other.closedWith, undefined);
});

test("Relay: regular events are forwarded to scope subscribers", async () => {
  const ws = fakeWs(5);
  const result = await dispatchRealtimeEvent({
    event: { type: "conversation.message.created", scope: "session:s1", payload: {} },
    topicSubscriptions: new Map([["session:s1", new Set([ws])]]),
    clients: [ws],
    removeFromScope: () => {},
    authorize: async () => true,
  });
  assert.equal(result.forwarded, 1);
  assert.match(ws.sent[0], /"type":"event"/);
});

// -----------------------------------------------------------------------------
// 6. conversations:list carries no content
// -----------------------------------------------------------------------------
test("conversations:list event payload contains only the sessionId", async () => {
  const published: string[] = [];
  stub(cacheRedis, "status", "ready");
  stub(cacheRedis, "publish", async (_channel: string, message: string) => {
    published.push(message);
    return 1;
  });
  await publishConversationListChanged("s1");
  assert.equal(published.length, 1);
  const event = JSON.parse(published[0]);
  assert.equal(event.scope, "conversations:list");
  assert.deepEqual(event.payload, { sessionId: "s1" });
});
