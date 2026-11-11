import assert from "node:assert/strict";
import { test, afterEach } from "node:test";
import { rbacService } from "../src/modules/rbac/services/rbac.service";
import { rbacRepository } from "../src/modules/rbac/repositories/rbac.repository";
import {
  assertSessionActor,
  type SessionActorContext,
} from "../src/modules/conversations/services/session-access";
import {
  classifyUpload,
  extractMediaKey,
  mediaAccessService,
} from "../src/modules/conversations/services/media-access.service";
import { mediaRepository } from "../src/modules/conversations/repositories/media.repository";
import { sendCustomerMessageSchema } from "../src/modules/conversations/schemas/conversation.schema";
import { buildFormSubmissionSchema } from "../src/modules/forms/schemas/form-submission.schema";
import { isAuthorizedForScope } from "../server/realtime-auth.mjs";
import { GET as mediaPreviewHandler } from "../app/api/conversations/media/preview/route";
import type { FormFieldDefinition } from "../src/modules/forms/types";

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
// 1. RBAC delegation guard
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

// -----------------------------------------------------------------------------
// 2. Conversation session ownership
// -----------------------------------------------------------------------------
const ctx = (over: Partial<SessionActorContext>): SessionActorContext => ({
  userId: 5,
  canRead: true,
  canReadAll: false,
  canReply: true,
  canResolve: true,
  ...over,
});

test("Session access: assignee may act on own session", () => {
  assertSessionActor({ session: { assignedAgentId: 5 }, ctx: ctx({}), mode: "act" });
  assertSessionActor({ session: { assignedAgentId: 5 }, ctx: ctx({}), mode: "view" });
});

test("Session access: other agent without read_all is forbidden", () => {
  assert.throws(
    () => assertSessionActor({ session: { assignedAgentId: 9 }, ctx: ctx({}), mode: "act" }),
    /assigned to you/
  );
  assert.throws(
    () => assertSessionActor({ session: { assignedAgentId: 9 }, ctx: ctx({}), mode: "view" }),
    /assigned to you/
  );
});

test("Session access: unassigned session — only read_all may take over", () => {
  assert.throws(
    () => assertSessionActor({ session: { assignedAgentId: null }, ctx: ctx({}), mode: "act" }),
    /not assigned/
  );
  assertSessionActor({
    session: { assignedAgentId: null },
    ctx: ctx({ canReadAll: true }),
    mode: "act",
  });
});

test("Session access: read_all supervisor may act on others' sessions", () => {
  assertSessionActor({
    session: { assignedAgentId: 9 },
    ctx: ctx({ canReadAll: true }),
    mode: "act",
  });
});

// -----------------------------------------------------------------------------
// 3. Media ownership & preview authorization
// -----------------------------------------------------------------------------
test("extractMediaKey: accepts internal keys/urls, rejects external & traversal", () => {
  assert.equal(
    extractMediaKey("conversations/images/customer_x/1_a_photo.png"),
    "conversations/images/customer_x/1_a_photo.png"
  );
  assert.equal(
    extractMediaKey("/api/conversations/media/preview?key=conversations/files/agent_1/doc.pdf&t=abc"),
    "conversations/files/agent_1/doc.pdf"
  );
  assert.equal(extractMediaKey("https://evil.example/x.png"), null);
  assert.equal(extractMediaKey("conversations/images/../../etc/passwd"), null);
  assert.equal(extractMediaKey(null), null);
});

test("classifyUpload: verifies magic bytes, rejects SVG/HTML/fake PDF", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assert.deepEqual(classifyUpload(png, "a.png"), { mimeType: "image/png", isImage: true });
  assert.deepEqual(classifyUpload(Buffer.from("%PDF-1.7 ..."), "a.pdf"), {
    mimeType: "application/pdf",
    isImage: false,
  });
  assert.equal(classifyUpload(Buffer.from("<svg onload=alert(1)>"), "x.svg"), null);
  assert.equal(classifyUpload(Buffer.from("<html><script>"), "x.html"), null);
  assert.equal(classifyUpload(Buffer.from("not a pdf"), "fake.pdf"), null);
  // HTML disguised as PNG by extension is not an image
  assert.equal(classifyUpload(Buffer.from("<html>"), "x.png"), null);
});

const mediaRow = (over: Record<string, unknown>) => ({
  id: "m1",
  key: "conversations/images/customer_a/1_x_a.png",
  roomId: "room_A",
  uploaderType: "CUSTOMER",
  uploaderId: "cust_A",
  fileName: "a.png",
  mimeType: "image/png",
  size: 10,
  createdAt: new Date(),
  ...over,
});

test("Customer attachments: foreign room keys are rejected", async () => {
  stub(mediaRepository, "findManyByKeys", (async () => [mediaRow({ roomId: "room_B" })]) as never);
  await assert.rejects(
    mediaAccessService.verifyCustomerAttachments("room_A", [
      { key: "conversations/images/customer_a/1_x_a.png" },
    ]),
    /tidak valid/
  );
});

test("Customer attachments: unknown keys are rejected", async () => {
  stub(mediaRepository, "findManyByKeys", (async () => []) as never);
  await assert.rejects(
    mediaAccessService.verifyCustomerAttachments("room_A", [
      { key: "conversations/files/customer_b/secret.pdf" },
    ]),
    /tidak ditemukan/
  );
});

test("Customer attachments: own uploads pass with server-trusted metadata", async () => {
  stub(mediaRepository, "findManyByKeys", (async () => [mediaRow({})]) as never);
  const result = await mediaAccessService.verifyCustomerAttachments("room_A", [
    { url: "/api/conversations/media/preview?key=conversations/images/customer_a/1_x_a.png", fileName: "spoofed.exe" },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].fileName, "a.png");
  assert.equal(result[0].mimeType, "image/png");
});

test("Agent attachments: cannot reuse another agent's or another room's upload", async () => {
  stub(mediaRepository, "findManyByKeys", (async () => [
    mediaRow({ roomId: null, uploaderType: "AGENT", uploaderId: "99" }),
  ]) as never);
  stub(mediaRepository, "bindToRoom", (async () => undefined) as never);
  await assert.rejects(
    mediaAccessService.verifyAndBindAgentAttachments(5, "room_A", [
      { key: "conversations/images/customer_a/1_x_a.png" },
    ]),
    /does not belong/
  );
});

test("Media preview: unauthenticated request is rejected (401)", async () => {
  const res = await mediaPreviewHandler(
    new Request("http://localhost/api/conversations/media/preview?key=conversations/images/customer_a/1_x_a.png")
  );
  assert.equal(res.status, 401);
});

test("Media preview: external URLs are never fetched (400)", async () => {
  const res = await mediaPreviewHandler(
    new Request("http://localhost/api/conversations/media/preview?url=http://169.254.169.254/latest/meta-data/")
  );
  assert.equal(res.status, 400);
});

// -----------------------------------------------------------------------------
// 4. Customer input validation
// -----------------------------------------------------------------------------
test("Customer message schema: strips spoofed system metadata", () => {
  const parsed = sendCustomerMessageSchema.parse({
    token: "x".repeat(32),
    content: "halo",
    metadata: {
      type: "FORM_SUBMISSION",
      senderName: "Admin",
      ticketId: "t1",
      formTemplateId: "f1",
      handleId: "btn-1",
    },
  });
  assert.deepEqual(parsed.metadata, { handleId: "btn-1" });
});

test("Customer message schema: rejects oversized content and empty/oversized tokens", () => {
  assert.equal(
    sendCustomerMessageSchema.safeParse({ token: "x".repeat(32), content: "a".repeat(4001) }).success,
    false
  );
  assert.equal(sendCustomerMessageSchema.safeParse({ token: "  ", content: "hi" }).success, false);
  assert.equal(sendCustomerMessageSchema.safeParse({ token: "x".repeat(129), content: "hi" }).success, false);
  // Legacy rooms may have short tokens; the DB lookup is the real check
  assert.equal(sendCustomerMessageSchema.safeParse({ token: "abcdef1234", content: "hi" }).success, true);
});

const fields: FormFieldDefinition[] = [
  { id: "1", name: "nama", label: "Nama", type: "TEXT", required: true, maxSizeMb: 10 },
  { id: "2", name: "jumlah", label: "Jumlah", type: "NUMBER", required: false, maxSizeMb: 10 },
  { id: "3", name: "tanggal", label: "Tanggal", type: "DATE", required: false, maxSizeMb: 10 },
  { id: "4", name: "produk", label: "Produk", type: "SELECT", required: true, options: ["Teh", "Kopi"], maxSizeMb: 10 },
  { id: "5", name: "keluhan", label: "Keluhan", type: "CHECKBOX", required: false, options: ["Rasa", "Kemasan"], maxSizeMb: 10 },
] as FormFieldDefinition[];

test("Form submission schema: valid answers pass and unknown keys are stripped", () => {
  const result = buildFormSubmissionSchema(fields).parse({
    nama: "Budi",
    jumlah: "3",
    tanggal: "2026-11-01",
    produk: "Teh",
    keluhan: ["Rasa"],
    injected: "<script>",
  });
  assert.equal(result.nama, "Budi");
  assert.equal("injected" in result, false);
});

test("Form submission schema: enforces required, options, number and date", () => {
  const schema = buildFormSubmissionSchema(fields);
  assert.equal(schema.safeParse({ produk: "Teh" }).success, false); // missing required nama
  assert.equal(schema.safeParse({ nama: "A", produk: "Susu" }).success, false); // bad option
  assert.equal(schema.safeParse({ nama: "A", produk: "Teh", jumlah: "abc" }).success, false);
  assert.equal(schema.safeParse({ nama: "A", produk: "Teh", tanggal: "kemarin" }).success, false);
  assert.equal(schema.safeParse({ nama: "A", produk: "Teh", keluhan: ["Harga"] }).success, false);
});

// -----------------------------------------------------------------------------
// 5. WebSocket session scope
// -----------------------------------------------------------------------------
test("WebSocket: read-only agent may subscribe only to sessions assigned to them", async () => {
  const ws = { user: { userId: 5 }, customerToken: null };
  const deps = (assignedAgentId: number | null) => ({
    loadAccess: async () => ({ superAdmin: false, permissions: new Set(["conversations.read"]) }),
    findSession: async () => ({ id: "s1", assignedAgentId }),
  });
  assert.equal(await isAuthorizedForScope(ws, "session:s1", null, deps(5)), true);
  assert.equal(await isAuthorizedForScope(ws, "session:s1", null, deps(9)), false);
  assert.equal(await isAuthorizedForScope(ws, "session:s1", null, deps(null)), false);
});

test("WebSocket: customer token must match the session's room", async () => {
  const ws = { user: null, customerToken: "room-token-abc" };
  const found = { loadAccess: async () => ({ superAdmin: false, permissions: new Set() }), findSession: async () => ({ id: "s1", assignedAgentId: null }) };
  const missing = { ...found, findSession: async () => null };
  assert.equal(await isAuthorizedForScope(ws, "session:s1", null, found), true);
  assert.equal(await isAuthorizedForScope(ws, "session:s1", null, missing), false);
  assert.equal(await isAuthorizedForScope(ws, "tickets:list", null, found), false);
});
