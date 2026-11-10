import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeHtml } from "../src/lib/sanitize";
import { GET } from "../app/api/conversations/media/preview/route";

test("sanitizeHtml: strips malicious script tags and content", () => {
  const dirty = "<p>Hello</p><script>alert('pwned')</script>";
  const clean = sanitizeHtml(dirty);
  assert.equal(clean, "<p>Hello</p>");
  assert.ok(!clean.includes("script"));
  assert.ok(!clean.includes("alert"));
});

test("sanitizeHtml: strips on* event handlers and img onerror vectors", () => {
  const dirty = '<p>Check this image <img src="x" onerror="alert(1)"> and <div onclick="evil()">click me</div></p>';
  const clean = sanitizeHtml(dirty);
  assert.ok(!clean.includes("onerror"));
  assert.ok(!clean.includes("onclick"));
  assert.ok(!clean.includes("alert(1)"));
});

test("sanitizeHtml: neutralizes javascript: protocol in links", () => {
  const dirty = '<p><a href="javascript:alert(1)">Click here</a></p>';
  const clean = sanitizeHtml(dirty);
  assert.ok(!clean.includes("javascript:"));
  assert.ok(!clean.includes("alert(1)"));
});

test("sanitizeHtml: strips dangerous embedded objects like iframe, embed, object, svg", () => {
  const dirty = `
    <p>Document</p>
    <iframe src="https://evil.com"></iframe>
    <svg onload="alert('svg-xss')"><circle cx="10" cy="10" r="5"/></svg>
    <object data="malicious.swf"></object>
  `;
  const clean = sanitizeHtml(dirty);
  assert.ok(!clean.includes("<iframe"));
  assert.ok(!clean.includes("<svg"));
  assert.ok(!clean.includes("<object"));
  assert.ok(!clean.includes("alert"));
});

test("sanitizeHtml: preserves legitimate rich text formatting produced by Tiptap", () => {
  const valid = `
    <p>Halo <strong>Budi</strong>, terima kasih telah menghubungi <em>Tong Tji</em>.</p>
    <p>Berikut daftar produk kami:</p>
    <ul>
      <li>Teh Melati Premium</li>
      <li>Teh Celup Wangi</li>
    </ul>
    <p>Silakan kunjungi <a href="https://tongtji.com" target="_blank" rel="noopener noreferrer">Website Resmi</a>.</p>
    <code>REF-12345</code>
  `;
  const clean = sanitizeHtml(valid);
  assert.ok(clean.includes("<strong>Budi</strong>"));
  assert.ok(clean.includes("<em>Tong Tji</em>"));
  assert.ok(clean.includes("<ul>"));
  assert.ok(clean.includes("<li>Teh Melati Premium</li>"));
  assert.ok(clean.includes('href="https://tongtji.com"'));
  assert.ok(clean.includes("<code>REF-12345</code>"));
});

test("Media Preview Route: rejects arbitrary external URL (SSRF Prevention)", async () => {
  const request = new Request("http://localhost:3000/api/conversations/media/preview?url=http://169.254.169.254/latest/meta-data/");
  const response = await GET(request);
  assert.equal(response.status, 400);
  const text = await response.text();
  assert.ok(text.includes("Access denied"));
});

test("Media Preview Route: rejects path traversal attempts in key", async () => {
  const request = new Request("http://localhost:3000/api/conversations/media/preview?key=conversations/../../etc/passwd");
  const response = await GET(request);
  assert.equal(response.status, 400);
});

test("Media Preview Route: rejects keys outside conversations/ prefix", async () => {
  const request = new Request("http://localhost:3000/api/conversations/media/preview?key=secrets/db_credentials.json");
  const response = await GET(request);
  assert.equal(response.status, 400);
});

test("Media Preview Route: requires authentication before serving any object", async () => {
  // SVG uploads are rejected at upload time; any stored key still needs an
  // agent session or a matching customer room token.
  const request = new Request("http://localhost:3000/api/conversations/media/preview?key=conversations/files/test.svg&name=vector.svg");
  const response = await GET(request);
  assert.equal(response.status, 401);
});

