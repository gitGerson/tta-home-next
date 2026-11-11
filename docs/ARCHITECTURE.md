# Next.js Architecture — Pragmatic Modular Monolith

> General-purpose application architecture for **Next.js App Router, TypeScript, MySQL, Prisma**, and **mandatory WebSocket synchronization, Redis infrastructure, S3-compatible storage, and external API adapters**. Inspired by Laravel's clear separation of responsibilities without copying Laravel's ceremony.

**Status:** Architecture and implementation guideline  
**Scope:** Project structure, boundaries, validation, database access, API delivery, authentication, Redis, background workers, object storage, external API adapters, real-time infrastructure, testing, and deployment.  
**Related:** `docs/UIUX.md` governs styling and interaction details (Radix UI, Plus Jakarta Sans, existing color palette).

## 1. Principles

1. **Start thin.** Introduce layers only when they solve a real problem; folders are not mandatory scaffolding.
2. **Keep one application domain split into focused modules.** Avoid global folders full of unrelated business logic.
3. **Separate boundaries.** UI and HTTP adapters handle input/output; services handle application rules; Prisma handles persistence.
4. **Keep the server authoritative.** Validate and authorize server-side; do not trust browser state.
5. **Make real-time synchronization a standard capability.** Every app implements a shared WebSocket lifecycle and event contract, while only relevant screens subscribe to updates.
6. **Do not couple UI to infrastructure.** Components consume typed operations and synchronized state, never Prisma or a raw gateway API.
7. **Use standard infrastructure consistently.** Provide Redis, an S3-compatible storage interface, and background worker infrastructure; invoke them only for features that need them.
8. **Isolate external providers.** Integrate third-party HTTP APIs through typed, provider-owned adapters using Ky + Zod by default; use official SDKs or appropriate protocol libraries for non-HTTP integrations.
9. **Favor readable, testable code over speculative abstractions.**

## 2. Recommended structure

```text
.
├── AGENTS.md
├── docs/
│   ├── ARCHITECTURE.md
│   └── UIUX.md
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts                         # Only when needed
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── (public)/page.tsx
│   │   ├── (protected)/layout.tsx       # If protected routes exist
│   │   ├── (protected)/example/page.tsx
│   │   └── api/v1/example/route.ts      # If an HTTP API is needed
│   ├── components/
│   │   ├── ui/                          # Radix-based shared primitives
│   │   ├── layout/
│   │   ├── overlays/
│   │   └── feedback/
│   ├── modules/
│   │   └── example/
│   │       ├── actions.ts              # If Server Actions are used
│   │       ├── components/             # Feature-specific UI
│   │       ├── schemas/
│   │       │   └── example.schema.ts
│   │       ├── services/
│   │       │   └── example.service.ts
│   │       ├── repositories/           # Optional; add only if useful
│   │       ├── types.ts                # If shared feature types are needed
│   │       └── __tests__/
│   ├── integrations/                    # Create providers only when needed
│   │   └── example-provider/
│   │       ├── client.ts                # Ky HTTP client (for HTTP providers)
│   │       ├── adapter.ts               # Application-facing operations
│   │       ├── schemas.ts               # Zod provider response schemas
│   │       └── types.ts
│   ├── infrastructure/
│   │   ├── redis/                       # Connection + lifecycle
│   │   ├── queue/                       # BullMQ queues and contracts
│   │   └── storage/                     # S3-compatible storage adapter
│   ├── jobs/                            # Job definitions/handlers
│   ├── realtime/
│   │   ├── client.ts                   # Browser connection manager
│   │   ├── contracts.ts                # Shared event schemas/types
│   │   └── sync.ts                     # Reconciliation/cache integration
│   └── lib/
│       ├── prisma.ts
│       ├── auth.ts                     # When authentication is needed
│       ├── access.ts                   # When authorization is needed
│       ├── errors.ts
│       └── env.ts
├── server.mjs                          # Unified Next.js HTTP + WebSocket server (/ws)
├── server/
│   └── workers/                        # Long-lived BullMQ worker process
│       └── index.ts
└── package.json
```

This is an **illustrative structure**, not a command to create empty files. Rename `example` for the application's actual domain; create only the modules, route groups, and subfolders used. The gateway and background workers can live in the same repository and deployment as Next.js while running as separate long-lived processes. Redis and S3-compatible storage are standard deployed capabilities, not required hops for every request.

## Environment configuration standard

Use **one documented `.env.example` contract** across projects. Keep the variable naming below consistent so deployment in aaPanel, local development, and CI/CD use the same configuration shape. `.env.example` contains placeholders only; `.env.local`, deployment secrets, and real `.env` files must never be committed.

- **S3** uses Laravel-compatible `AWS_*` names. `AWS_ENDPOINT` is the S3 API endpoint; `AWS_URL` is an optional public asset base URL. `NEXT_PUBLIC_CDN_URL` is exposed to browsers and **must not** contain credentials or private bucket paths. Public CDN URLs are for intentionally public objects only; use short-lived signed URLs for private assets.
- **Database** uses `DB_*` names as the main application configuration. Prisma requires a valid MySQL URL wherever its installed version/configuration expects one. Assemble `DATABASE_URL` from validated `DB_*` values in deployment/startup tooling, or supply `DATABASE_URL` separately and keep it synchronized; do not assume Prisma automatically understands `DB_HOST` or that every Prisma version reads connection URLs in the same place. URL-encode special characters in username/password. `DB_CHARSET` is a connection/configuration concern rather than a universal Prisma option.
- **Redis** uses `REDIS_*`; BullMQ and caching may share one Redis server but should use distinct key prefixes (and separate Redis instances where isolation is needed). Use a durable Redis configuration for queues; do not rely on an eviction-prone cache for essential jobs. `REDIS_CLIENT=ioredis` records the chosen client.
- **Session** uses `SESSION_SECRET`, generated cryptographically for each environment. Use at least 32 random bytes and a secure session implementation. Do not ship a shared example secret.
- **LDAP** retains the provided `LDAP_*` names for projects with directory authentication; LDAP is a supported integration, **not a requirement** for every application. Prefer LDAPS or StartTLS in production; never use plaintext credential binds over an untrusted network. Avoid logging sensitive directory information.
- **WebSocket** uses single-port unified architecture (`server.mjs`) on `/ws`. Browser client automatically connects to the current host (`/ws`) when `NEXT_PUBLIC_WS_URL` is omitted. For reverse proxies or separate domains, `NEXT_PUBLIC_WS_URL` must use `wss://` in production. Dedicated gateway port (`WS_PORT=4001`) is replaced by the unified server listening on the primary `PORT` (default 3000).
- **API adapters** use provider-prefixed values such as `QONTAK_API_BASE_URL` and `QONTAK_API_TOKEN`; do not create placeholder provider variables unless the integration is actually installed. Providers' private tokens stay server-only.
- **Queue/worker** uses `QUEUE_*` for prefixes/concurrency; workers are separate processes. Set jobs and retries in code, not by relying on implicit HTTP retry behavior.

Canonical examples live in `.env.example` alongside this document. Validate all active configuration with Zod in `src/lib/env.ts` during startup, failing early on missing required settings. Optional integrations must only be validated when enabled. Treat `NEXT_PUBLIC_*` as publicly exposed and never put secrets there.

## 3. Responsibility boundaries

| Layer | Owns | Does not own |
|---|---|---|
| Next.js page / Server Component | Rendering, data selection, composition | Database query details, domain mutations |
| Client Component | Local interaction, drafts, optimistic visuals | Database credentials, authoritative business rules |
| Server Action | Server-side mutation boundary, input parsing, response shape | Large application workflows |
| Route Handler | HTTP integration/API boundary, authentication, validation, status codes | Duplicated business logic |
| Schema (Zod) | Input and event-shape validation | Database authorization |
| Service | Application rules, authorization, transaction orchestration | HTTP request/response objects |
| Repository (optional) | Reusable or complex Prisma queries | Business decisions, generic CRUD ceremony |
| Prisma / MySQL | Persistence and database constraints | UX state and WebSocket transport |
| Real-time gateway | Unified Next.js + ws server (`server.mjs`) on `/ws`: Authenticated connections, room subscriptions, event delivery via Redis Pub/Sub | Primary durable record storage |
| Shared real-time client | Connection state, subscription lifecycle, deduplication, reconciliation | Direct database mutations |
| Redis infrastructure | Cache, rate limiting, ephemeral coordination, BullMQ backend | Durable application record of truth |
| Background workers / BullMQ | Asynchronous processing, bounded retries, idempotent execution, failure recording | HTTP rendering or permanent business data storage |
| S3-compatible storage adapter | Upload/download/delete, private objects, signed URLs | Domain-level file access permission decisions |
| External API adapter | Vendor-specific authentication, transport, timeout, response validation, error mapping | Application rules and business workflows |

### Laravel correspondence

| Laravel | Next.js equivalent |
|---|---|
| Web route + Blade/Inertia | App Router page/layout |
| API Controller | Route Handler (`route.ts`) |
| Form Request | Zod boundary schema |
| Service / Action class | Module service |
| Eloquent | Prisma Client, optional repository |
| Policy / Gate | Server-side access checks in services/boundaries |
| Middleware | `proxy.ts` when supported/appropriate; not a substitute for authorization |
| Resource | Explicit DTO / serializer |
| Migration / Seeder | Prisma migrations / optional seed script |

## 4. Data flow

### Read (Server Component)

```text
GET /example
  → Next.js page (server)
  → authentication/authorization if required
  → listEntries(filters)
  → Prisma (directly or via optional query repository)
  → MySQL
  → minimal DTOs
  → rendered UI
```

### Write (Server Action or Route Handler)

```text
Form / user action
  → Server Action (internal UI) OR Route Handler (HTTP client)
  → authenticate/authorize if needed + validate with Zod
  → service applies rules and commits using Prisma
  → canonical persisted result + revision
  → cache invalidation / response
  → committed event published to WebSocket subscribers (directly or by an outbox worker)
  → relevant clients reconcile to canonical state
```

**An accepted database write is the source of truth.** Do not broadcast a successful change before it commits. For reliable delivery across crashes, persist an outbox event in the same MySQL transaction and publish asynchronously with a worker. Post-commit best-effort publishing is acceptable only where snapshot recovery and event-loss tolerance are explicitly documented.

### WebSocket lifecycle

```text
Browser WebSocket client
  → authenticated WSS connection
  → gateway authorizes subscriptions
  → events validated, sequenced, and delivered
  → client deduplicates and applies/re-fetches canonical state
  → on disconnect: reconnect, reauthorize, and reconcile gaps
```

## 5. Module design

- Modules represent functional capabilities, not technical layers spread across the whole app.
- Keep feature UI, schemas, services, and optional query helpers together.
- Share public operations across modules through explicit service APIs. Avoid importing other modules' internal repositories directly.
- Server Actions and API handlers may both call the same service; do not implement the same rule twice.
- A static page does not need a service. A one-off query does not need a repository.

### Service vs. repository

**Service:** Determines what may happen, enforces rules, and coordinates transactions.  
**Repository (optional):** Encapsulates repeated, complex, or specialized queries and persistence details.

Default to **Server Action → Service → Prisma → MySQL**. Add a repository only when its query boundary reduces duplication or complexity. Do not write an all-purpose `BaseRepository<T>` or wrap each Prisma call simply to mirror another framework. If a service uses transactions, pass the correct Prisma transaction client into any repository functions used within it.

## 6. Generic CRUD example (illustrative)

These snippets demonstrate boundaries, **not** a built-in `Entry` domain or production-ready copy/paste code. Replace `Entry` and the fields with the application's actual data model.

```ts
// src/modules/example/schemas/example.schema.ts
import { z } from 'zod'

export const createEntrySchema = z.object({
  title: z.string().trim().min(1).max(120),
})

export type CreateEntryInput = z.infer<typeof createEntrySchema>
```

```ts
// src/modules/example/services/example.service.ts
import type { CreateEntryInput } from '../schemas/example.schema'
import { prisma } from '@/lib/prisma'

export async function createEntry(input: CreateEntryInput) {
  // Enforce any applicable server-side access and domain rules here.
  return prisma.entry.create({
    data: { title: input.title },
    select: { id: true, title: true, updatedAt: true },
  })
}
```

```ts
// src/modules/example/actions.ts
'use server'

import { revalidatePath } from 'next/cache'
import { createEntrySchema } from './schemas/example.schema'
import { createEntry } from './services/example.service'

export async function createEntryAction(raw: unknown) {
  // Authenticate and authorize here or through the service when required.
  const input = createEntrySchema.parse(raw)
  const result = await createEntry(input)
  revalidatePath('/example')
  // After commit: publish a canonical event through the server-side publisher.
  // Use a durable outbox where guaranteed delivery is required.
  return result
}
```

Do not depend on the illustrative action alone for security. Production actions and route handlers must enforce any relevant authorization; Zod validates shape, not permission. Database constraints must enforce uniqueness and integrity under concurrency.

## 7. Mandatory WebSocket architecture

All applications using this guideline must define and implement a shared WebSocket connection, subscription, and reconciliation strategy. **This does not mean every route or query needs real-time updates.**

### 7.1 Transport and runtime

- Browser: **native WebSocket API** via one shared connection manager per relevant app session (`src/realtime/client.ts`), connecting to `/ws` on current origin or `NEXT_PUBLIC_WS_URL`; do not open sockets independently in presentational components.
- Server: **Unified Next.js + WebSocket Server (`server.mjs`)** using Node.js `http.createServer` and `ws` (`WebSocketServer({ noServer: true })`) on the single primary application port (`PORT`, default `3000`).
  - Intercepts HTTP `upgrade` requests on path `/ws`.
  - Authenticates clients via session cookies (`auth_session`) or token (`?token=`).
  - Non-`/ws` upgrade requests (such as Next.js Turbopack HMR) are delegated directly to Next.js `app.getUpgradeHandler()`.
  - Multi-instance event broadcasting is coordinated across server processes via Redis Pub/Sub relay (`REALTIME_REDIS_CHANNEL`).
- Production: use `wss://` behind reverse proxy (Nginx / aaPanel), authenticate upgrades, enforce origin/payload limits.
- Keep an event publisher interface server-side (`src/realtime/publisher.ts`) so services do not depend on connection objects.

### 7.2 Standard event envelope

```ts
export type RealtimeEvent<T = unknown> = {
  eventId: string       // Unique event identifier for deduplication
  type: string          // Generic event name, e.g. "entity.updated"
  scope: string         // Authorized subscription scope
  entityId?: string
  revision: number      // Monotonic per entity or relevant scope
  occurredAt: string    // ISO 8601
  operationId?: string  // Correlates originating mutation/acknowledgement
  payload: T            // Validated, minimal, authorized data
}
```

Events must be validated, intentionally versioned, permission-filtered, and idempotent to apply. Event IDs and revision numbers serve different purposes: deduplication versus ordering/gap detection.

### 7.3 Mutation, delivery, and recovery

1. Client may show a pending/optimistic state, with an operation identifier when relevant.
2. Server validates input and authorization and commits to MySQL.
3. A committed result/event is published to authorized subscribers; acknowledgements identify authoritative state.
4. Clients match acknowledgements to optimistic changes and ignore duplicate events.
5. Clients detect stale or missing revisions and fetch a fresh canonical snapshot (or replay if implemented).
6. If persistence is rejected, times out, or conflicts, revert/reconcile the optimistic assumption and show actionable feedback.
7. Reconnect with bounded exponential backoff and jitter, reauthenticate, resubscribe, and reconcile changes missed while offline.

Broadcasts are **not** evidence that a database write succeeded. Never silently overwrite active drafts when a remote event arrives. Protect user focus, scroll, and unsaved edits. Apply remote updates quietly when no action is required.

### 7.4 Required connection states

| State | Expected behavior |
|---|---|
| Connected | No distracting permanent status unless useful |
| Reconnecting | Subtle status when live freshness matters |
| Offline | Never imply data is synchronized; disable unsupported operations |
| Pending mutation | Contextual saving indicator, avoid duplicate submissions |
| Conflict / stale data | Review, retry, or refresh path, not silent overwrite |
| Reconnected | Restore authorized subscriptions and reconcile latest state |

Do not promise durable offline writes without an explicit offline queue and conflict policy. Presence indicators and collaborative cursors are optional.

## 8. Redis and background processing (mandatory infrastructure)

- Provision **Redis** for caching, transient coordination, rate limiting, and job-queue backing. **MySQL remains authoritative** for durable business data.
- Use **BullMQ** as the default Redis-backed job queue and run workers as separately managed long-lived Node.js processes; do not depend on a web request staying alive for critical asynchronous processing.
- Cache only where it improves measurable performance. Use namespaced keys, explicit TTLs, invalidation rules, and appropriate authorization boundaries. Never store credentials in plain cache entries or assume ephemeral Redis keys are durable records.
- Define each job's payload schema, idempotency key, retry/backoff policy, timeout behavior, observability, and terminal failure handling. External notifications, large file post-processing, and resilient API integration are common reasons to enqueue jobs.
- **Redis Pub/Sub is not a durable event queue.** Use durable job state, an outbox, and/or canonical database snapshots for recovery; never assume a Pub/Sub broadcast guarantees delivery.
- Do not put unrelated simple reads, CRUD operations, or all business logic through Redis merely because it is provisioned.

### Transactional outbox for reliable effects

```text
Service commits MySQL transaction
  ├── Persist business change
  └── Persist outbox event (same transaction)
             ↓
Outbox dispatcher / durable background worker
  ├── External API adapter
  ├── Push or other notification
  └── WebSocket event publisher
```

Expect at-least-once processing unless stronger semantics are explicitly designed: use unique operation IDs, deduplication, and idempotent consumers. Do not hold MySQL transactions open while calling external services. If enqueuing to Redis fails after a database commit, a persisted outbox record must remain recoverable.

## 9. S3-compatible object storage (mandatory infrastructure)

- Standardize on an **S3-compatible storage contract**, not a particular provider (e.g. AWS S3 or MinIO). Use the appropriate S3 SDK behind an application-owned adapter.
- Use object storage for application-managed attachments, images, exports, and other files; do not use it for ordinary database fields or force every feature to upload objects.
- Store stable object keys and metadata in MySQL; keep private objects private by default and generate short-lived signed URLs only after access checks.
- Validate file type, size, permissions and content where appropriate; use random/unpredictable object keys and constrain upload/download permissions.
- For browser direct uploads, issue narrowly scoped presigned operations, validate ownership upon completion, and handle unclaimed/orphaned objects.
- Plan cleanup and reconciliation for operations spanning MySQL and S3: there is no shared ACID transaction between them. Define lifecycle and deletion/retention rules.

A small application-facing contract can expose `upload`, `getSignedDownloadUrl`, and `delete` without forcing service code to know provider SDK objects.

## 10. External API adapters (mandatory integration pattern)

- Put each external provider behind its own adapter under `src/integrations/<provider>/`; never scatter provider URLs, credentials, or vendor-specific payloads across feature services.
- **Default HTTP stack: Ky + Zod.** Ky handles HTTP transport, timeout, and request hooks; Zod validates the shape of untrusted responses and incoming webhooks. Prefer typed domain-level return values over leaking vendor response objects.
- Choose **openapi-fetch** instead when a trustworthy OpenAPI specification supports generated typing; use an official SDK for services such as Firebase, and a dedicated client for protocols such as LDAP. Do not force those integrations through Ky.
- Keep credentials server-side; validate webhook signatures where available. Set explicit timeouts, redact secrets and personal data from logs, and map vendor failures to stable application errors.
- **Do not automatically retry non-idempotent POST requests** unless the remote API provides an idempotency key or equivalent guarantee. Use BullMQ for bounded, observable retries and escalation/manual recovery when needed.
- Services choose *when* an integration should run; adapters own *how* the provider is called. Keep adapter code free of unrelated domain decisions.

Example (illustrative, not a real provider):

```ts
// src/integrations/example-provider/client.ts
import ky from 'ky'

export const client = ky.create({
  prefixUrl: process.env.EXAMPLE_PROVIDER_URL,
  timeout: 10_000,
  retry: { limit: 2, methods: ['get'] },
  headers: { Accept: 'application/json' },
})
```

```ts
// src/integrations/example-provider/adapter.ts
import { z } from 'zod'
import { client } from './client'

const ExternalItem = z.object({ id: z.string(), name: z.string() })

export const exampleProvider = {
  async getItem(id: string) {
    const raw = await client.get(`items/${encodeURIComponent(id)}`).json<unknown>()
    return ExternalItem.parse(raw)
  },
}
```

Use an environment variable validated during server startup; the optional `EXAMPLE_PROVIDER_URL` above is placeholder configuration and must be set for the adapter to work. Provider authentication must be added according to its actual contract.

## 11. Authentication and authorization

- Public-only apps may not need login; protected operations must use trusted server-side identity and permission checks.
- Perform authorization where data is read or mutated; UI visibility and early redirects are not security boundaries.
- Derive trusted actor identity from the authenticated request, not arbitrary browser-provided identifiers.
- Apply least privilege; check both collection queries and individual resources when access is restricted.
- WebSocket authentication and subscription authorization must follow the same access policy as HTTP operations.
- Sessions are revocable: the session JWT carries `tv` (token version) and `getSession()` / the WebSocket upgrade reject it when `users.is_active` is false or `users.token_version` changed. Disabling an account or "Sign out all devices" bumps the version and publishes `auth.session.revoked`, which closes the user's sockets (close code `4401`).
- Two public hosts, one app: `APP_URL` (internal CRM, e.g. `crm.tongtji.com`) and optional `CUSTOMER_APP_URL` (customer web chat, e.g. `chat.tongtji.com`). `proxy.ts` (rules in `src/lib/host-routing.ts`) serves only customer surfaces on the customer host (`/c/*`, `/inbound`, `/inbound/start`, media preview/upload, static assets — everything else 404) and redirects those surfaces from the CRM host to the customer host (308). Customer links are built with `buildCustomerChatUrl` (`src/lib/app-urls.ts`). WebSocket upgrades on the customer host never attach an agent identity. Host routing is a convenience boundary, not an authorization layer.
- Shared list scopes (e.g. `conversations:list`) carry identifiers only; content travels on per-entity scopes that are authorized individually. Ownership changes (e.g. transfers) publish `conversation.session.access_changed` so the gateway re-authorizes existing subscribers.

## 12. Database and Prisma

- Use MySQL as the persistent source of truth and Prisma for schema/migrations and queries.
- Define appropriate foreign keys, uniqueness constraints, and indexes for actual query patterns. Review generated migration SQL before deployment.
- Never run destructive resets against an existing production database. Separate development/test seeds from production data.
- Respect installed Prisma versions: client generation, adapters, runtime imports, and configuration differ between major versions; follow the repository's locked version.
- Use Prisma transactions for multi-write invariants. Keep transactions short and avoid broadcasting from inside uncommitted transactions.
- Serialize `Date`, `Decimal`, `BigInt`, and other non-JSON values deliberately when producing client DTOs/API responses.

## 13. Next.js runtime, cache, and state

- Use an appropriate Node.js runtime for code paths requiring Prisma or other Node-only dependencies.
- Server Components call server services directly; do not fetch your own internal API just to retrieve server-side data.
- Choose Server Actions for internal UI writes and Route Handlers for explicit HTTP/API contracts; both invoke shared services.
- Deliberately invalidate affected cache tags/paths after mutations; do not assume WebSocket events automatically refresh server-rendered content.
- Keep personalized or access-controlled responses correctly scoped in caches.
- Distinguish local UI state, server/cache state, optimistic writes, and connection state.
- UI styling and primitives follow `docs/UIUX.md`: **Radix UI**, **Plus Jakarta Sans**, and the **existing color tokens**. Architecture does not redefine that palette.

## 14. Testing and quality gates

- Unit-test validation and service rules.
- Integration-test Prisma queries and database constraints with a dedicated test database.
- Test Server Actions and HTTP contracts, including invalid input and unauthorized behavior when applicable.
- Cover concurrency, retries, duplicate mutations, transaction rollback, and cache invalidation.
- Test Redis cache TTL/invalidation, queued job retries, failed jobs, worker restarts, and outbox replay.
- Test S3 upload authorization, signed URL expiry, object cleanup, and failed uploads.
- Contract-test external API adapters with mocked transport: timeouts, malformed responses, forbidden responses, rate limits, and idempotent retries.
- **WebSocket tests are mandatory:** upgrade/auth, topic authorization, duplicate-event handling, stale revisions, dropped connections, reconnection, subscription cleanup, and snapshot recovery.
- Validate typecheck, lint, relevant tests, and production build before release.

## 15. Agent checklist for a new module

1. Identify the smallest module and route structure that meets the need.
2. Reuse existing shared UI primitives and theme tokens; consult `docs/UIUX.md`.
3. Define boundary schemas and database constraints only where necessary.
4. Implement services first; add repositories only for useful complex/repeated queries.
5. Provide authentication/authorization where required.
6. Connect Server Actions or Route Handlers without duplicating service logic.
7. Implement caching behavior and determine whether the change produces a synchronized WebSocket event.
8. Use the S3 storage adapter for managed files; Redis/BullMQ for async tasks or ephemeral caching when relevant.
9. Put any external provider behind an integration adapter; use Ky + Zod by default for HTTP providers.
10. Follow the shared gateway/event contract; do not create ad-hoc sockets in components.
11. Test normal, invalid, failure, retry, and real-time recovery paths.
12. Keep documentation and abstractions proportional to actual complexity.

## 16. When not to add more layers

- Do not introduce repositories for simple one-off Prisma calls.
- Do not introduce global state for a local form.
- Do not create a REST endpoint solely to call it from a Server Component.
- Do not add a monorepo solely because multiple modules exist.
- Do not create empty folders to satisfy an example tree.
- Do not broadcast events for purely local visual changes.
- Do not introduce extra component libraries that compete with Radix UI.
- Do not use Redis as a replacement for MySQL business records.
- Do not introduce S3 uploads into features that do not manage files.
- Do not create generic integration adapter frameworks or duplicate HTTP clients for every feature.

## References

- https://nextjs.org/docs/app
- https://nextjs.org/docs/app/guides/authentication
- https://nextjs.org/docs/app/getting-started/mutating-data
- https://www.prisma.io/docs/orm
- https://github.com/websockets/ws
- https://redis.io/docs/latest/
- https://docs.bullmq.io/
- https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html
- https://github.com/sindresorhus/ky
- https://zod.dev/

---

**Principle:** Maintain a simple, server-authoritative modular monolith with standard Redis, S3-compatible storage, typed external adapters, reliable background processing, and consistent real-time synchronization—without coupling any feature to unnecessary infrastructure or a specific business domain.
