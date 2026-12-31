<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agent Guidelines (`tta-crm`)

> [!CAUTION]
> ### STRICT GIT & REPOSITORY POLICY
> **JANGAN PERNAH MEMBUAT COMMIT DAN MEMPUSH SENDIRI.**
> Never create git commits (`git commit`) or push to remote branches (`git push`) autonomously under any circumstances. All git commits and pushes must remain strictly under the user's manual control, unless the user explicitly commands you in the prompt to perform a commit or push. The agent's responsibility is solely to read, write, edit, and test local code in the workspace and explain the changes to the user.

Always consult the project documentation in `docs/` before designing or implementing features:
- **Product Requirements (PRD):** [`docs/PRODUCT-PRD.md`](./docs/PRODUCT-PRD.md) — Internal CRM Customer Care (Tong Tji) product scope, MVP pillars, user journeys, functional requirements, domain modules, and open decisions.
- **Architecture & Infrastructure:** [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Pragmatic Modular Monolith, boundary rules, Prisma/MySQL persistence, Redis & BullMQ workers, S3-compatible object storage, external API adapters, environment configuration, and real-time synchronization.
- **UI/UX & Frontend:** [`docs/UIUX.md`](./docs/UIUX.md) — Visual language, Radix UI component architecture, Plus Jakarta Sans typography, semantic theming, and real-time UX behavior.
- **Next.js 16 Docs:** `node_modules/next/dist/docs/` — Authoritative reference for the installed Next.js version.

---

## 1. Tech Stack & Confirmed Packages

| Layer | Standard |
| --- | --- |
| Framework & Package Manager | Next.js 16 (App Router), React 19, TypeScript, **pnpm** |
| Styling | Tailwind CSS v4 + existing CSS semantic theme variables |
| UI Primitives | **Radix UI primitives** (do not introduce competing primitive libraries such as Base UI, and **do not install `dnd-kit`**) |
| Typography & Icons | **Plus Jakarta Sans** (`next/font/google`, `--font-jakarta`) + **Lucide React** |
| Forms & Validation | **Zod** at all boundaries + **React Hook Form** for interactive/custom forms |
| Chatbot Graph Editor | **React Flow** (`@xyflow/react`) with custom node components |
| Chat Virtualization | **TanStack Virtual** (`@tanstack/react-virtual`) for long message histories |
| PWA & Push Notifications | **Serwist** (installable Agent PWA) + **Firebase Cloud Messaging** (`firebase`, `firebase-admin`) |
| Database & ORM | **MySQL** (authoritative source of truth) + **Prisma** |
| Cache & Queues | **Redis** (`ioredis`) + **BullMQ** (long-lived worker process in `server/workers/`) |
| Object Storage | Private **S3-compatible storage** (MinIO / AWS S3) behind `src/infrastructure/storage/` |
| External APIs | Provider-owned adapters (`src/integrations/<provider>/`): **Ky + Zod** for **Mekari Qontak** and **HOME**, official SDK for **Firebase**, dedicated client for **LDAP** |
| Real-Time Sync | **Unified Single-Port WebSocket architecture**: Custom Next.js server (`server.mjs`) on `/ws` using Node `http` + `ws` (`noServer: true`) + Redis Pub/Sub relay, with shared native browser `WebSocket` (`src/realtime/`) |

---

## 2. Product Domain & MVP Scope (`docs/PRODUCT-PRD.md`)

### Core Product Model (Tong Tji Customer Care CRM)
- **WhatsApp Entry Only:** Mekari Qontak / WhatsApp is used **strictly for initial contact** (sending an automated opening reply with a personal web-chat link). All subsequent chatbot flows, live agent conversations, form submissions, tickets, and Work Order escalations happen inside the **CRM web application**.
- **Single-Company Internal CRM:** Do **not** introduce multi-tenant (`companyId` / tenant-bypass) architecture, two-way WhatsApp chat workspaces, or a custom HOME UI.

### Functional Pillars & Domain Rules
1. **Channel & Customer Sessions (`conversations`, `messaging`):**
   - Consume Qontak `room interaction` and `room_created` webhooks; map each customer to **one fixed room** via `channel_integration_id` + `account_uniq_id` with distinct follow-up sessions (`ConversationSession`).
   - Authorize customer web-chat links using opaque, unguessable, revocable session tokens—**never** expose raw Qontak IDs as bearer credentials.
   - Enforce the **T&C / Privacy Policy consent gate** before executing the customer's first selected category action (**Produk** / **Kuliner**).
   - Load returning customers' historical sessions sequentially on demand (upward pagination).
   - Call the **Qontak Resolve Room API** whenever the chatbot or assigned agent resolves a conversation.
2. **MVP-01 — Chatbot & Flow Builder (`chatbot`, `office-hours`):**
   - Infinite visual node canvas (`@xyflow/react`) with pan/zoom, dotted grid, permanent `Start` node, quick-add popover, interactive preview/simulation, and graph validation (detecting unreachable/orphan/dead-end paths).
   - Separate **Draft** and **Published** flow versions.
   - Node capabilities: **Text** (dynamic variables + media), **Button** (max 3 buttons), **List** (1–10 options), **Form**, **Branch**, **Reuse Bot Response**, and node actions (`None`, `Resolve`, `Assign` to a service specialization).
   - **Centralized Office Hours:** Evaluate office hours automatically at the system level when a flow reaches `Assign`—do not require admins to manually draw office-hours branches.
3. **MVP-02 — Multi-Agent Workspace (`assignments`, `canned-responses`, `notifications`):**
   - **In-Hours Round-Robin:** Automatically assign incoming handovers to agents in the target specialization (**Produk** / **Kuliner**) using atomic Round-Robin. There is **no manual claim pool** and **no agent-controlled Online/Busy/Away toggle** (availability is governed centrally by office hours; outside-hours contacts receive the configured automated message/form).
   - **3-Column Desktop / Responsive Mobile PWA:** Conversation list, virtualized active chat (`@tanstack/react-virtual`), and customer/ticket/escalation context drawer.
   - Support agent-to-agent transfers (within or across specializations) with full conversation history, `/` shortcut canned responses, and background **FCM push notifications** that deep-link directly to the conversation.
4. **MVP-03 — Custom Form Builder & Tickets (`forms`, `tickets`):**
   - Visual admin form template builder supporting `Text`, `Text Area`, `Select/Dropdown`, `Radio`, `Checkbox`, `Date`, `Number`, and `File/Media`.
   - Forms are triggered by a chatbot `Form` node or agent shortcut, and **can only be filled and submitted by the customer** in the web chat.
   - Customer submission validates inputs, stores private evidence in S3, and creates a unique **Ticket** (`New` → `In Progress` → `Escalated` → `Resolved` → `Closed`) linked to the customer identity and session.
5. **MVP-04 — HOME Work Order Integration (`work-orders`):**
   - Fetch active PICs from HOME filtered by receiving department (**Produksi**, **Marketing**, **Audit**).
   - Require **mandatory active PIC selection** before submitting escalation payload (ticket details, form responses, accessible evidence links, originating agent).
   - Mark the CRM ticket `Escalated` **only after** HOME confirms creation and returns a `WO ID`.
   - Synchronize HOME status/investigation updates back to CRM (updating completed investigations to `Resolved`) and provide a **BullMQ retry queue + manual resend** for failed transmissions.

### Canonical Domain Modules & Integrations (`docs/PRODUCT-PRD.md` §6.3)
Create modules and integrations only as features are implemented:
- **Modules (`src/modules/`):** `conversations`, `messaging`, `chatbot`, `assignments`, `office-hours`, `canned-responses`, `forms`, `tickets`, `work-orders`, `notifications`.
- **Integrations (`src/integrations/`):** `qontak`, `home`, `firebase`, `ldap`.
- **Open Decisions (`docs/PRODUCT-PRD.md` §11, `O-01`–`O-12`):** Before implementing ambiguous areas (e.g., whether basic LDAP login `O-01` or minimal audit logging `O-02` is in MVP vs Non-MVP, link expiration `O-03`, all-agents-offline fallback `O-05`, or HOME webhook/polling contracts `O-07`/`O-12`), verify stakeholder sign-off or ask for clarification.

---

## 3. Architecture & Responsibility Boundaries (`docs/ARCHITECTURE.md`)

### Pragmatic Modular Monolith
- **Start thin:** Introduce files, folders, and layers only when they solve a real problem. Never create empty scaffolding directories, generic `BaseRepository<T>` wrappers, or generic integration adapter frameworks.
- **Feature modules (`src/modules/<domain>/`):** Keep feature-specific `actions.ts`, `components/`, `schemas/`, `services/`, and optional `repositories/` together.
- **Cross-module communication:** Share capabilities via explicit service functions—never import another module's internal repository directly.
- **Standard infrastructure (`src/infrastructure/`, `src/integrations/`, `src/jobs/`, `server/`):** Redis, BullMQ workers, and S3-compatible storage are standard deployed capabilities, but must only be invoked by features that actually need them.

### Layer Ownership
| Layer | Owns | Does Not Own |
| --- | --- | --- |
| **Server Components / Pages** | Rendering, data selection, composition (call services directly) | Database query details, domain mutations, fetching internal HTTP routes |
| **Client Components** | Local interaction, form drafts, optimistic visuals | Database credentials, authoritative rules, ad-hoc WebSocket connections |
| **Server Actions & Route Handlers** | Mutation/HTTP boundary, auth checks, Zod input parsing, status codes | Duplicated business logic or large workflows |
| **Services** | Application rules, authorization, transaction orchestration (`prisma.$transaction`) | HTTP request/response objects, vendor SDK details |
| **Repositories (Optional)** | Reusable or complex Prisma queries (pass transaction client when inside `$transaction`) | Business decisions, one-off simple queries |
| **Prisma / MySQL** | Durable persistence, foreign keys, unique constraints, query indexes | UX state, WebSocket transport |
| **Redis & BullMQ Workers** | Cache, rate limiting, ephemeral coordination, async jobs, bounded retries | Durable business record of truth |
| **S3 Storage Adapter** | Upload/download/delete, private objects, short-lived signed URLs | Domain-level file access permission decisions |
| **External API Adapters** | Vendor auth, Ky transport, timeouts, Zod response validation, error mapping | Application rules and business workflows |
| **Real-Time Gateway & Client** | Authenticated WS connections, topic authorization, deduplication, reconciliation | Primary durable storage or direct DB mutations |

### Authentication & Authorization
- The server is authoritative. Never rely on UI visibility, client-side checks, or early route redirects (`proxy.ts`) as a security boundary.
- Derive actor identity strictly from the authenticated server request (agent/admin session or customer opaque room token), not browser-supplied arguments.
- Enforce least-privilege authorization inside services and data boundaries (and apply the exact same policies to WebSocket upgrades, topic subscriptions, and signed S3 URLs).

### RBAC & Module Permission Lifecycle Rules
- **No Pre-Emptive Permissions or Roles:** Define roles and permissions **strictly** for domain modules that actually exist and are implemented in the codebase. Never speculative-code or pre-declare permissions for unbuilt features.
- **Mandatory On New Module Creation:** Every time a new domain module is implemented (e.g., `conversations`, `chatbot`, `office-hours`, `canned-responses`, `forms`, `tickets`, `work-orders`):
  1. Declare its granular permissions in `src/modules/rbac/constants.ts` (`PERMISSIONS` and `INITIAL_PERMISSIONS`).
  2. Register the module domain category in `PERMISSION_DOMAINS` inside `src/modules/rbac/components/RoleModal.tsx`.
  3. **Always assign all new permissions to the `super_admin` role** in `INITIAL_ROLES` (`src/modules/rbac/constants.ts`) and ensure `rbacService.seedDefaultRbac()` synchronizes them.
  4. Run `pnpm run rbac:seed` (or update migrations) so the database reflects the new permissions and grants them to `super_admin`.

---

## 4. Environment Configuration Standard (`docs/ARCHITECTURE.md`)

Maintain one canonical `.env.example` contract with placeholders only (never commit `.env.local` or real secrets). Validate active configuration at startup in `src/lib/env.ts` with Zod, and validate optional integrations only when enabled:

- **Database (`DB_*` & `DATABASE_URL`):** Use `DB_*` (`DB_HOST`, `DB_CHARSET`, etc.) as the primary config and assemble/synchronize `DATABASE_URL` for Prisma (URL-encoding special characters in credentials).
- **Redis & Queues (`REDIS_*`, `QUEUE_*`):** Use `REDIS_CLIENT=ioredis`. Separate BullMQ and cache key prefixes; use durable Redis settings for queues.
- **S3 Storage (`AWS_*`, `NEXT_PUBLIC_CDN_URL`):** Use Laravel-compatible `AWS_*` names (`AWS_ENDPOINT`, optional `AWS_URL`). `NEXT_PUBLIC_CDN_URL` is for intentionally public objects only and must never contain credentials or private bucket paths.
- **Session (`SESSION_SECRET`):** At least 32 cryptographically random bytes per environment.
- **LDAP (`LDAP_*`):** Optional directory integration; use LDAPS or StartTLS in production and never log sensitive directory data.
- **WebSocket (`WS_*`, `NEXT_PUBLIC_WS_URL`):** Single-port unified architecture via `server.mjs`. Browser client defaults to `${protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws` when `NEXT_PUBLIC_WS_URL` is omitted. In production reverse proxy or custom deployments, `NEXT_PUBLIC_WS_URL` must use `wss://`. Never expose internal gateway secrets in `NEXT_PUBLIC_*`. Dedicated secondary port (`4001`) is deprecated in favor of unified `/ws`.
- **External Providers:** Use provider-prefixed server-only variables (e.g., `QONTAK_API_BASE_URL`, `QONTAK_API_TOKEN`, `HOME_*`, `FIREBASE_*`) only when the integration is installed.

---

## 5. Mandatory Infrastructure Patterns (`docs/ARCHITECTURE.md`)

### 5.1 Mandatory WebSocket Synchronization
- **Transport & Unified Server:** Run a custom unified Node.js HTTP server (`server.mjs`) that serves Next.js App Router on the primary application port (`PORT`, default `3000`) and intercepts HTTP `upgrade` requests on path `/ws` using `ws` (`WebSocketServer({ noServer: true })`). Non-`/ws` upgrade requests (such as Next.js Turbopack HMR) are delegated directly to `app.getUpgradeHandler()`. Multi-instance event broadcasting is coordinated across processes via Redis Pub/Sub (`REALTIME_REDIS_CHANNEL`). Browser clients use one shared native `WebSocket` manager (`src/realtime/client.ts`, `contracts.ts`, `sync.ts`). **Presentational components must never open direct WebSocket connections.**
- **Source of Truth & Outbox:** A committed MySQL write is the only source of truth. Never broadcast before a transaction commits. For guaranteed delivery across crashes, persist an outbox event in the same MySQL transaction and publish asynchronously via a worker.
- **Standard Event Envelope (`RealtimeEvent<T>`):**
  ```ts
  export type RealtimeEvent<T = unknown> = {
    eventId: string;      // Unique ID for client-side deduplication
    type: string;         // Domain event name, e.g. "entity.updated"
    scope: string;        // Authorized subscription scope
    entityId?: string;
    revision: number;     // Monotonic per entity/scope for ordering & gap detection
    occurredAt: string;   // ISO 8601 timestamp
    operationId?: string; // Correlates with originating client mutation
    payload: T;           // Minimal, Zod-validated, permission-filtered data
  };
  ```
- **Reconciliation & UX:** Deduplicate by `eventId`, verify contiguous `revision` numbers, and fetch an authoritative snapshot on gaps/conflicts. **Never** overwrite active form drafts, close open dialogs, steal focus, or reset scroll on remote events. Reconnect with bounded exponential backoff + jitter.

### 5.2 Redis & Background Processing (BullMQ)
- **MySQL is authoritative:** Never use Redis as a replacement for durable business records (messages, sessions, tickets, flows) or assume Redis Pub/Sub is a durable queue.
- **BullMQ Workers (`server/workers/`, `src/jobs/`):** Run workers in a separate long-lived Node.js process. Define Zod payload schemas, idempotency keys, bounded retry/backoff policies, timeouts, and terminal failure handling for every job (e.g., Qontak Resolve Room, HOME Work Order push/retries, FCM notifications).
- **Transactional Outbox:** Do not hold MySQL transactions open while calling external APIs, sending notifications, or publishing WebSocket events. Persist the business write and outbox record together in MySQL, then dispatch asynchronously with idempotent at-least-once consumers.
- **Caching:** Cache only where it measurably improves performance, using namespaced keys, explicit TTLs, invalidation rules, and strict authorization scoping.

### 5.3 S3-Compatible Object Storage
- **Adapter Contract (`src/infrastructure/storage/`):** Encapsulate the S3 SDK behind a minimal application contract (`upload`, `getSignedDownloadUrl`, `delete`).
- **Security & Metadata:** Store random/unpredictable object keys and metadata in MySQL (for customer complaint evidence and chatbot media). Keep objects private by default and generate short-lived signed URLs only after server-side access checks. Validate file type, size, permissions, and content.
- **Direct Uploads & Cleanup:** Use narrowly scoped presigned operations for browser uploads, verify ownership on completion, and reconcile/clean up orphaned or deleted objects across MySQL and S3.

### 5.4 External API Adapters
- **Isolation (`src/integrations/<provider>/`):** Separate `client.ts`, `adapter.ts`, `schemas.ts`, and `types.ts`. Never leak vendor response shapes or scatter provider URLs/credentials into domain services.
- **Default Stack (`Ky + Zod`):** Use `ky` with explicit timeouts and restricted GET retries, and validate all untrusted responses and webhook payloads with `zod` (use official SDKs for Firebase/FCM and dedicated clients for LDAP).
- **Safe Retries & Security:** Never auto-retry non-idempotent `POST` requests (such as HOME Work Order creation) without an idempotency key; use BullMQ for observable retries and manual recovery. Verify webhook signatures (e.g., Qontak/HOME), deduplicate webhook events, redact secrets/PII from logs, and map vendor errors to stable application errors.

---

## 6. UI/UX & Component Standards (`docs/UIUX.md`)

### Visual Foundations
- **Philosophy:** Calm interface, clear hierarchy, predictable interaction, and progressive disclosure.
- **Spacing & Density:** Follow a **4px spacing scale** (`4, 8, 12, 16, 24, 32, 48, 64` px). Use proximity and whitespace before adding borders or cards. Standard desktop control height is `36–44px` with `>= 44×44px` touch targets where practical.
- **Color Palette & Semantic Tokens:** **Preserve the repository's existing color palette and theme variables.** Map components to semantic tokens (`--background`, `--foreground`, `--surface`, `--surface-foreground`, `--primary`, `--primary-foreground`, `--muted`, `--muted-foreground`, `--border`, `--ring`, `--destructive`, `--success`, `--warning`). Never hardcode scattered color literals or invent a new palette.
- **Typography (`Plus Jakarta Sans`):** Load via `next/font/google` (`--font-jakarta`). Use regular (`400`) and medium (`500`) for most UI controls and body text, semibold (`600`) for headings/hierarchy, and avoid heavy `700+` weights. Use `tabular-nums` for numeric columns, counters, totals, and dates.

### Component & Interaction Rules
- **Radix UI Ownership:** Build interactive primitives (`ui/`, `overlays/`) on Radix UI. Keep shared components domain-neutral and purely presentational.
- **Surface Selection (Modal-Oriented, Not Modal-Only):**
  - Small value edits → Inline editing.
  - Short/focused create or edit → `AppDialog` / `FormDialog`.
  - Bounded detailed view → `DetailDialog` / `ResponsiveDialog` / Drawer.
  - High-impact/irreversible action → `ConfirmDialog` (Radix Alert Dialog).
  - Multi-stage flows or bulk data workspaces (Agent 3-column workspace, Chatbot flow canvas, Form builder) → Dedicated page or workspace (avoid nested dialogs).
- **Overlays & Forms:** Always include visible labels (placeholders are not labels), accessible dialog titles/descriptions, focus restoration on close, duplicate-submit prevention, and unsaved-change confirmation before discarding dirty forms.
- **Asynchronous Feedback:** Explicitly support `loading`, `empty`, `pending`, `success`, `error`, `offline`, and `conflict` states. Prefer inline/local indicators over global spinners or noisy toasts.
- **Accessibility:** Target WCAG 2.2 AA contrast, full keyboard navigation, screen-reader semantics, and honor `prefers-reduced-motion` (keep standard transitions between `120–220ms`).

---

## 7. Implementation Checklist & Quality Gates

Before completing any feature or module task:
1. **Verify Docs & Conventions:** Check `docs/PRODUCT-PRD.md`, `docs/ARCHITECTURE.md`, `docs/UIUX.md`, and `node_modules/next/dist/docs/`.
2. **Environment & Boundaries First:** Validate required env vars in `src/lib/env.ts`, define Zod boundary schemas, and implement server-side services with authorization before wiring Server Actions or Route Handlers.
3. **RBAC & Permissions Registration:** Whenever introducing a new domain module, declare its permissions in `src/modules/rbac/constants.ts`, register the domain group in `src/modules/rbac/components/RoleModal.tsx`, assign the new permissions to `super_admin` in `INITIAL_ROLES`, and execute `pnpm run rbac:seed`.
4. **Infrastructure Discipline:** Use the S3 adapter only when managing files, Redis/BullMQ for async jobs/ephemeral cache, and `src/integrations/<provider>/` (`Ky + Zod`) for external HTTP providers (Qontak, HOME).
5. **Cache & Real-Time Sync:** Invalidate affected Next.js caches (`revalidatePath` / `revalidateTag`) and publish post-commit `RealtimeEvent` payloads (or transactional outbox records) where applicable.
6. **UI States & Accessibility:** Verify keyboard navigation, focus management, responsive layout, unsaved-draft protection, and semantic theme token usage.
7. **Testing & Verification:**
   - Unit-test Zod schemas and service domain rules (e.g., office-hours evaluation, Round-Robin assignment, chatbot graph validation, ticket transitions).
   - Integration-test Prisma queries, atomic assignment transactions, and database constraints against a test database.
   - Test Redis cache TTL/invalidation, BullMQ job retries/failures/worker restarts, and transactional outbox replay when used.
   - Test S3 upload authorization, signed URL expiry, and orphaned object cleanup when used.
   - Contract-test external API adapters (Qontak, HOME) with mocked transport (timeouts, malformed payloads, duplicate webhooks, 403/429, idempotent retries).
   - **Mandatory WebSocket tests:** authentication/upgrade, topic authorization, deduplication, stale revision recovery, reconnection, and subscription cleanup.
   - Run typecheck, `pnpm run lint`, relevant test suites, and `pnpm run build`.

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
