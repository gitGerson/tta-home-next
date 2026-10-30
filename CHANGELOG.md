# Changelog

All notable changes to the **Tong Tji Customer Care CRM (`tta-crm`)** project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Added
* **Mobile Sidebar Drawer & Navigation (`SidebarContext`):** Integrated mobile hamburger triggers `[☰]` across all application screens (Live Chat, Tickets, Dashboard, Settings, Chatbot).
* **Responsive Mobile Headers:** Shortened responsive title display (e.g. `Support Tickets`) on viewports `< 640px` and replaced text badges with compact 7px live pulsing dots (`•`) to prevent collision with action controls.
* **Horizontal Scroll Wrappers:** Added smooth touch scrolling (`overflow-x-auto` with `scrollbar-thin`) to large data tables (`AgentLeaderboard`, `TicketsTable`) and `Tabs.List` on mobile viewports.
* **Daily Activity Trend Chart Touch Scroll:** Dynamically calculated canvas minimum width to ensure daily bar charts and date labels stay within card bounds without overflowing on narrow screens.

### Changed
* **Dashboard Mobile Header Optimization:** Deferred non-critical filters (`Rentang Waktu` segmented controls, `Periode` info badge, and `Export CSV` button) on mobile screens (`< 640px`) to bring executive KPI cards directly above the fold.
* **Settings & Tickets Header Alignment:** Optically aligned hamburger menu button `[☰]` with page icons (`Ticket`, `Settings`) and heading baselines.

### Fixed
* **Tickets Header Collision:** Resolved overlap issue where the `[ ↻ ]` refresh button was rendered on top of the `Live` WebSocket badge on mobile screens.
* **Chat Stream Pane Declaration Order:** Fixed variable initialization order for `sessionId` in `ChatStreamPane.tsx`.

### Security
* **SSRF Neutralization in Media Preview (SEC-01):** Removed arbitrary `fetch(urlParam)` proxy fallback in `app/api/conversations/media/preview/route.ts`. Enforced strict `conversations/` path prefix, path traversal protection (`..`, `//`), and forced `Content-Disposition: attachment` on SVG files to block SVG-embedded JavaScript execution.
* **Stored XSS Sanitization (SEC-02):** Centralized HTML sanitization in `src/lib/sanitize.ts` using `isomorphic-dompurify`. Sanitized all rich-text message rendering in `ChatMessageItem.tsx`, customer web-chat bubbles (`CustomerChatView.tsx`), and T&C modals (`CustomerTncModal.tsx`).
* **WebSocket Scope Authorization (SEC-03):** Implemented `isAuthorizedForScope` in `server.mjs` and `server/realtime-auth.mjs`. Enforced agent session authentication for internal CRM scopes, user-matching on notification streams, and customer session token validation against Prisma database records.
* **External Webhook Signature Enforcement (SEC-04):** Closed signature verification bypass in HOME Work Order webhook (`app/api/webhooks/home/route.ts`), enforcing mandatory HMAC SHA-256 signatures with HTTP 401 on invalid/missing headers. Enforced fail-closed behavior for Qontak callback tokens in production (`src/modules/webhook/services/webhook.service.ts`).
* **Customer Session Token Entropy (SEC-05):** Increased customer web-chat token generation from 5 random bytes (40-bit) to 8 bytes (64-bit / 16 hex characters) in `conversation.repository.ts`, delivering $16.7\text{ million}\times$ stronger brute-force resistance while keeping links concise.
* **Production Session Secret Validation (SEC-06):** Added strict Zod `.superRefine` in `src/lib/env.ts` requiring $\ge 32$-character non-placeholder `SESSION_SECRET` in production, backed by runtime fail-fast guards in `src/lib/auth.ts` and `server.mjs`.
* **LDAP TLS Certificate Validation (SEC-07):** Added configurable `LDAP_REJECT_UNAUTHORIZED` (default `true`) in `src/lib/env.ts`, `src/config/ldap.ts`, and enforced TLS certificate verification across `createLdapClient` and `startTLS` in `src/lib/ldap.ts`.
* **Redis Rate Limiter on Public Endpoints (SEC-08):** Implemented atomic rate limiter in `src/infrastructure/redis/rate-limiter.ts` with graceful fail-open fallback. Applied rate limiting to agent login (5 attempts / 5 min), file uploads (20 uploads / min with HTTP 429 & `Retry-After`), and customer chat entry (60 requests / min).
* **Global Browser Security Headers (SEC-09):** Configured standard HTTP security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) in `next.config.ts`.

---

## [0.3.0] - 2026-10-28

### Added
* **Progressive Web App (PWA) Support:** Added `manifest.json`, web app icons, and Service Worker registration using Serwist.
* **Push Notifications (Firebase Cloud Messaging):**
  * FCM web client token registration and subscription management.
  * `DeviceToken` table in MySQL to store agent browser FCM tokens.
  * Server-side push notification dispatcher triggered on new customer message arrivals and ticket assignments.
* **Sound & Visual In-App Alerts:** Audible notification tone and toast alerts when incoming chat requests are received.

### Changed
* Optimized conversation list items with React memoization (`React.memo`) and unread badge counters.
* Replaced Radix `SegmentedControl` in live chat filter tabs with custom high-contrast accessible pills.

---

## [0.2.0] - 2026-10-24

### Added
* **HOME Work Order Integration (`work-orders`):**
  * Direct escalation bridge from CRM support tickets to Tong Tji HOME Work Order system.
  * Department filtering (`Produksi`, `Marketing`, `Audit`) and active Person-in-Charge (PIC) selection dialog.
  * Asynchronous BullMQ background worker queue for guaranteed delivery and observable retry handling.
* **Executive Dashboard & Analytics (`reports`):**
  * Real-time KPI summary cards (Total Tickets, In Progress, Resolution Rate %, First Response Time, Average Resolution Time).
  * Interactive Daily Activity Trend chart comparing incoming complaints vs. resolved tickets.
  * Agent Performance Leaderboard with handled ticket volume tracking.

---

## [0.1.5] - 2026-10-18

### Added
* **Terms & Conditions (T&C) and Privacy Consent Gate:**
  * Mandatory consent acceptance gate in customer web-chat before initiating category selection (*Produk* / *Kuliner*).
  * Admin T&C builder and versioning under Settings.
* **Custom Form Builder (`forms`):**
  * Visual dynamic form template builder supporting `Text`, `Textarea`, `Dropdown`, `Radio`, `Checkbox`, `Number`, `Date`, and `File` fields.
  * Secure presigned S3 upload validation for complaint photo/video evidence.
  * Direct form dispatching inside active agent live chat streams.

---

## [0.1.2] - 2026-10-12

### Added
* **Chatbot Flow Canvas (`chatbot`):**
  * Interactive node canvas powered by React Flow (`@xyflow/react`) featuring pan/zoom and dotted grid.
  * Node capabilities: `Text` (dynamic variables), `Media`, `Button`, `List`, `Form`, `Branch`, and `Reuse Bot Response`.
  * Node actions: `Resolve Qontak Room`, `Assign to Agent` (with service specialization).
  * Interactive Flow Simulator drawer for end-to-end conversation testing before publication.
  * Graph validation to detect orphaned nodes, dead-ends, and unhandled branches.
* **Centralized Office Hours Scheduler (`office-hours`):**
  * Weekly shift scheduling with automatic evaluation when chatbot flows reach handover.
  * Automated outside-hours response templates.

---

## [0.1.0] - 2026-10-05

### Added
* **Multi-Agent Live Chat Workspace (`conversations`, `messaging`):**
  * 3-column layout: Conversation filter list, virtualized message thread, and customer/ticket drawer.
  * Real-time WebSocket synchronization (`RealtimeEvent` envelopes) with Redis Pub/Sub relay across app instances.
  * Canned responses with `/` keyboard shortcut.
  * Agent-to-agent transfers with complete historical session preservation.
* **Customer Support Tickets (`tickets`):**
  * Complete ticket state machine (`New`, `In Progress`, `Escalated`, `Resolved`, `Closed`).
  * Instant category classification, priority tagging, and inline status updates.
* **Mekari Qontak WhatsApp Integration (`integrations/qontak`):**
  * Webhook listener for WhatsApp room creation and customer inbound contact.
  * Automatic opening reply with secure opaque customer web-chat link.
  * Room resolve API call synchronization.

---

## [0.0.1] - 2026-09-28

### Added
* Initial project scaffolding with Next.js 16 (App Router), React 19, TypeScript, and Tailwind CSS v4.
* Pragmatic Modular Monolith architecture setup (`src/modules/`, `src/infrastructure/`, `src/integrations/`).
* Unified Single-Port Node.js HTTP + WebSocket server (`server.mjs`).
* Database schema definition using MySQL and Prisma ORM.
* S3-compatible private object storage adapter (MinIO / AWS S3).
* Redis client (`ioredis`) and BullMQ background worker infrastructure.
* Role-Based Access Control (RBAC) engine with seed scripts and default `super_admin` credentials.
* Enterprise LDAP authentication adapter.

