# Product Requirements Document (PRD)
## Internal CRM Customer Care — Tong Tji

| Field | Value |
|---|---|
| Document | Product Requirements Document |
| Source baseline | CRM Tong Tji PRD v1.0.0 (22 pages) |
| Working revision | **v1.1 — technical alignment draft** |
| Status | Draft for stakeholder review; **not an approved scope change** |
| Product type | Internal CRM with customer-facing web live chat |
| Reference standards | `docs/ARCHITECTURE.md`, `docs/UIUX.md` |
| Technical decisions | Package choices confirmed in project planning conversation |

> **Change policy.** Sections marked **[PRD]** preserve the requirements in the source PRD. Sections marked **[Technical decision]** reflect the finalized engineering stack. Sections marked **[Proposed]** are implementation recommendations, not agreed business requirements. Sections marked **[Open]** need business or integration confirmation. This document does not replace API specifications, acceptance-test cases, or an FRD.

---

## 1. Product overview [PRD]

### 1.1 Problem

Customers prefer WhatsApp for product information, complaints, culinary/outlet inquiries, reservations, large orders, and other requests. Handling entire conversations through Mekari Qontak can produce outgoing-message usage fees beyond the basic allocation. Customer Care also needs central conversation handling, structured complaint intake, and escalation to responsible departments.

### 1.2 Product approach

Use **Mekari Qontak / WhatsApp for initial contact only**: an automated opening reply supplies a personal web-chat link. Subsequent chatbot interactions, customer-agent chat, form submissions, tickets, and Work Order escalation occur in the internal CRM web application. WhatsApp is not a full two-way messaging workspace in the MVP.

### 1.3 Business goals

1. Minimize WhatsApp outbound message usage and related incremental cost.
2. Centralize multi-agent customer-care conversations.
3. Offer automated self-service before human handover.
4. Collect customer-submitted structured complaints and supporting evidence.
5. Escalate relevant tickets to the HOME Work Order system and synchronize resolution.

### 1.4 Primary actors

| Actor | Responsibility |
|---|---|
| Customer | Open personal link, accept T&C, interact with chatbot/agent, submit forms |
| Customer Care Agent — Produk / Kuliner | Handle assigned chats, use canned responses, transfer chat, send forms, manage tickets and escalations |
| Admin / Supervisor | Configure flow builder, office hours, canned responses, form templates, and permitted administration |
| HOME stakeholder — Produksi / Marketing / Audit | Handle escalated Work Orders in HOME; HOME UI is not developed in this project |

---

## 2. Product scope [PRD]

### 2.1 MVP pillars

| ID | MVP | Scope |
|---|---|---|
| MVP-01 | Chatbot & Chatbot Builder | Interactive web chatbot, configurable node graph, draft/published flows, preview and validation |
| MVP-02 | Multi-Agent Workspace & Distribution | Live chat, specialization, office-hours-based Round-Robin, transfers, canned responses, responsive agent PWA, FCM notifications |
| MVP-03 | Custom Form Builder & Tickets | Admin-configured form templates, customer-only in-chat completion, file attachments, ticket creation and lifecycle |
| MVP-04 | HOME Work Order Integration | Fetch active department PICs, mandatory PIC selection, push escalation, store WO ID, synchronize status, retry failures |

### 2.2 Shared foundational features

- Qontak webhook intake, fixed customer room mapping, new-session handling, Resolve Room synchronization.
- Customer web live chat with history, consent, category actions, queue status.
- Authorized internal agent/admin access and role boundaries.
- Real-time message exchange and durable persistence.
- Storage of customer evidence and chatbot media.

### 2.3 Non-MVP in original scope

- Comprehensive supervisor real-time monitoring dashboard.
- Comprehensive reporting and audit analytics and exports.
- Centralized user/employee management and SSO-directory integration as a dedicated management feature.

### 2.4 Explicitly out of scope

- Full two-way customer service inside WhatsApp.
- Replacing Mekari Qontak with another vendor.
- Building or redesigning the HOME user interface.
- Multi-tenant/company-scoped architecture **[Technical decision: excluded from general architecture; not a CRM PRD feature]**.

> **[Open] Scope overlap:** The source PRD also calls LDAP login and RBAC requirements in §3.9 and activity auditing in §3.10. Therefore, distinguish *basic secure login and essential audit records* from the explicitly deferred *centralized user-management module and comprehensive analytics*. Exact MVP inclusion remains to be approved.

---

## 3. User journeys [PRD]

### Flow A — WhatsApp entry and web chat

1. Customer sends any initial WhatsApp message to official Customer Care.
2. Qontak automation sends an opening reply with the customer's personal web-chat link.
3. Customer opens the chat directly (no landing page).
4. Chatbot displays a welcome message and Produk / Kuliner quick actions.
5. Before the selected service action proceeds, customer accepts T&C / Privacy Policy; the selected action then sends automatically.
6. The customer can return using the same link; past sessions remain available through sequential history loading.

### Flow B — Chatbot and self-service

1. Published chatbot flow starts at the configured Start node.
2. Customer navigates Text, Button, List, Form, Branch, and reused bot-response nodes.
3. If a path resolves the question, the bot closes with its configured message and resolves the Qontak room.
4. If the path reaches Assign, the system evaluates current office hours centrally.

### Flow C — Handover and agent chat

1. During office hours, the system chooses agents from the relevant specialty using Round-Robin and shows a queue status.
2. Outside office hours, the system sends the configured outside-hours message instead of putting the customer into the active agent queue; the flow may offer a form.
3. Assigned agent receives the chat in the workspace, communicates in real time, uses `/` canned replies, transfers chats, or sends a form.
4. Transferred agents see the same complete conversation history.
5. Agent resolves the conversation; CRM calls the Qontak Resolve Room API.

### Flow D — Form and ticket

1. Admin configures a form template.
2. A chatbot Form node or agent shortcut sends the form into the conversation.
3. Customer—not agent—fills the form, adds evidence, and submits.
4. CRM validates input, creates a unique Ticket ID, links it to customer and session, and sets `New`.
5. Agent processes or escalates the ticket as appropriate.

### Flow E — HOME Work Order escalation

1. Agent reviews a ticket and initiates escalation.
2. CRM fetches active PICs for Produksi / Marketing / Audit from HOME.
3. Agent chooses a mandatory active PIC.
4. CRM posts ticket identity, issue description, customer details, form data, evidence links, chosen department/PIC, and originating agent.
5. HOME returns WO ID, initial status/PIC, and timestamp; CRM stores WO ID and marks ticket `Escalated`.
6. HOME completion/status data synchronize back to CRM; a completed investigation updates ticket to `Resolved` and informs the agent.
7. Failed transmission enters a retry path with a manual resend option.

---

## 4. Functional requirements [PRD]

### 4.1 Channel integration and session management

| ID | Requirement |
|---|---|
| FR-CH-01 | Consume Qontak `room interaction` webhook and relevant `room_created` events |
| FR-CH-02 | Derive unique customer mapping from `channel_integration_id` + `account_uniq_id` |
| FR-CH-03 | Maintain one fixed room per customer identity, allowing distinct follow-up sessions |
| FR-CH-04 | Keep customer link associated with that room, including returning-customer history |
| FR-CH-05 | Call Qontak Resolve Room when CRM agent/bot ends a conversation |
| FR-CH-06 | Display chat-first customer page, welcome messages, quick replies, T&C and queue state |
| FR-CH-07 | Load historical sessions sequentially on demand via upward history navigation |

### 4.2 MVP-01 — Chatbot & Builder

| ID | Requirement |
|---|---|
| FR-BOT-01 | Visual graph canvas with pan, zoom, dotted grid, permanent Start, quick-add nodes and edge/port connections |
| FR-BOT-02 | Support Text Message with dynamic variables and media attachments |
| FR-BOT-03 | Button nodes support at most 3 buttons; List nodes support 1–10 options |
| FR-BOT-04 | Support Form, Branch, Reuse Bot Response and default fallback behavior |
| FR-BOT-05 | Node settings allow response name, header, content, tags and `None` / `Resolve` / `Assign` actions |
| FR-BOT-06 | `Assign` supports configurable service specializations; initial examples Produk and Kuliner |
| FR-BOT-07 | Evaluate office-hours rules at system level on `Assign`, not through required manually drawn office-hours branches |
| FR-BOT-08 | Provide interactive preview/simulation and detect unreachable/orphan/dead-end graph paths |
| FR-BOT-09 | Separate Draft and Published flow states |

### 4.3 MVP-02 — Multi-Agent Workspace

| ID | Requirement |
|---|---|
| FR-AG-01 | Assign in-hours chats to the correct specialization using Round-Robin; no manual claim pool |
| FR-AG-02 | Agent availability follows centralized office-hours settings; no agent-controlled Online/Busy/Away toggle |
| FR-AG-03 | Agent workspace shows conversation list, active conversation, customer/ticket context, and queue/message indicators |
| FR-AG-04 | Send and receive messages in real time, retaining history across transfers |
| FR-AG-05 | Transfer to another agent within or across specialization groups |
| FR-AG-06 | Use `/` shortcut for canned responses; admin can create, edit, categorize and deactivate templates |
| FR-AG-07 | Offer installable responsive agent PWA with mobile navigation and access to chat, forms and escalation |
| FR-AG-08 | Register approved FCM device tokens and send background notifications for assignment, transfer and new messages |
| FR-AG-09 | Push notification deep-links to the relevant customer conversation |

### 4.4 MVP-03 — Custom Forms & Tickets

| ID | Requirement |
|---|---|
| FR-FRM-01 | Admin can visually configure form templates without developer intervention |
| FR-FRM-02 | Fields: Text, Text Area, Select/Dropdown, Radio, Checkbox, Date, Number, File/Media |
| FR-FRM-03 | Forms may be categorized by service use case; sent from bot Form node or agent shortcut |
| FR-FRM-04 | Form completion and submission are restricted to the customer in the web chat |
| FR-FRM-05 | Submission creates unique Ticket ID linked to customer identity and Session ID |
| FR-FRM-06 | Ticket stores category/subcategory, timestamp, form responses, evidence, and responsible agent |
| FR-FRM-07 | Support `New`, `In Progress`, `Escalated`, `Resolved`, `Closed` ticket statuses |

### 4.5 MVP-04 — HOME integration

| ID | Requirement |
|---|---|
| FR-HOME-01 | Retrieve active PIC lists filtered by chosen receiving department |
| FR-HOME-02 | Require valid selected PIC before escalation request is sent |
| FR-HOME-03 | Submit complete ticket context, attachments as accessible links, and originating agent to HOME |
| FR-HOME-04 | Save returned WO ID, status, assigned PIC, and timestamp; mark CRM ticket `Escalated` only on confirmed success |
| FR-HOME-05 | Synchronize HOME progress and completion/solution updates back to CRM |
| FR-HOME-06 | Provide retry queue and manual retry after transmission failure |

### 4.6 Support permissions and logging

- Agent: assigned conversations, canned replies, form distribution, ticket handling and permitted escalation.
- Admin/Supervisor: flow builder, office-hours configuration, master canned replies, form-template administration.
- Customer: access only the personal customer-room content authorized by their secure link/session.
- Internal LDAP authentication and full audit/logging scope: **[Open: reconcile with Non-MVP classification]**.

---

## 5. UI/UX requirements [PRD + Technical decision]

| Surface | PRD requirements | Confirmed design approach |
|---|---|---|
| Customer live chat | Direct mobile-first chat, consent dialog, quick replies, queue status, in-chat form and history | Custom Radix-based UI; Tailwind CSS 4; Plus Jakarta Sans; current project palette |
| Agent workspace | Desktop 3-column layout: conversation list, messages, metadata/escalation; responsive mobile tabs/drawer | Custom components with Radix; TanStack Virtual for long histories |
| Chatbot builder | Infinite interactive node canvas, settings drawer, quick-add popover, preview, validation | React Flow `@xyflow/react`, custom node components |
| Form builder | Visual template editor, configurable fields, form preview | Custom designer; React Hook Form + Zod custom renderer |
| Notifications | Mobile PWA, background push and deep links | Serwist + Firebase Cloud Messaging |

**Global UX constraints:** Reuse `docs/UIUX.md` for accessible Radix interaction primitives, modal/focus behavior, semantic design tokens, Plus Jakarta Sans, responsive layout, low-noise real-time updates and loading/error/conflict states. No dnd-kit dependency. Node connection and canvas manipulation are provided by React Flow; the custom form editor may implement its own field-arrangement interaction.

---

## 6. Technical architecture [Technical decision]

### 6.1 Shared stack

| Responsibility | Choice |
|---|---|
| Application | Next.js App Router, TypeScript, modular monolith |
| Styling/components | Tailwind CSS 4, Radix UI, Plus Jakarta Sans, Lucide React |
| Persistence | MySQL + Prisma |
| Runtime data and coordination | Redis (`ioredis`) |
| Async jobs / retries | BullMQ workers on Redis |
| Media/files | Private S3-compatible object storage (MinIO or equivalent) |
| Live events | Native browser WebSocket + `uWebSockets.js` gateway |
| Vendor HTTP adapters | Ky + Zod, adapter per provider |
| Graph editor | React Flow (`@xyflow/react`) |
| Conversation virtualization | `@tanstack/react-virtual` |
| Custom form rendering | React Hook Form + Zod + application-owned Radix UI components |
| PWA | Serwist |
| Push | FCM (`firebase`, `firebase-admin` as applicable) |
| Authentication | LDAP adapter for internal users, **subject to scope confirmation** |
| Package management | pnpm |

### 6.2 Responsibility boundaries [Proposed]

```text
Customer Chat / Agent Workspace / Admin Builders (Next.js)
          | HTTP actions / authenticated WebSocket events
          v
Application services (conversation, chatbot, assignment, tickets)
          |------------------|------------------|
          v                  v                  v
      Prisma/MySQL      Redis / BullMQ       S3 Storage
          |                  |                  |
          +-------- durable domain state ------+
          |
          +--> Qontak / HOME adapters (Ky + Zod)
          +--> FCM notifications (Firebase SDK)
          +--> uWebSockets.js gateway --> connected clients
```

- **Server Actions / Route Handlers** accept and validate input; application services enforce rules.
- **Repositories remain optional.** Services may use Prisma directly for simple queries.
- **MySQL is canonical** for durable messages, sessions, tickets and published flow definitions; Redis is not the permanent record.
- WebSocket events notify clients of committed changes, not proof of persistence by themselves.
- **Background workers** handle durable external retries and push dispatch; avoid non-idempotent duplicate submissions.
- **Adapter boundaries** encapsulate Qontak/HOME authentication, payloads, timeouts and response validation.
- No multi-tenancy implementation or tenant-bypass convention.

### 6.3 Suggested CRM modules [Proposed]

```text
src/
  app/                 # customer, internal workspace, admin, APIs
  components/          # shared Radix UI / feedback / overlays
  modules/
    conversations/    # fixed rooms, sessions, history
    messaging/        # message persistence and delivery rules
    chatbot/          # graph authoring, validation and runtime
    assignments/      # round-robin and transfers
    office-hours/     # operating schedules
    canned-responses/
    forms/            # templates and customer responses
    tickets/          # lifecycle and evidence
    work-orders/      # escalation orchestration
    notifications/    # push delivery orchestration
  integrations/
    qontak/
    home/
    ldap/
    firebase/
  infrastructure/
    database/
    redis/
    queue/
    storage/
    realtime/
  jobs/
```

Folders are examples, not an instruction to generate every layer before it is used.

### 6.4 Mandatory environment conventions [Technical decision]

Use the shared `.env.example` conventions from `docs/ARCHITECTURE.md`: `AWS_*`, `DB_*`, `REDIS_*`, `QUEUE_*`, `SESSION_SECRET`, `LDAP_*`, `WS_*`, `NEXT_PUBLIC_WS_URL`, and provider-prefixed API configuration. Keep credentials server-only; no real credentials in this PRD or source control. Prisma connection settings must be wired intentionally to the chosen `DB_*` convention.

---

## 7. Data model concepts [Proposed — not final schema]

| Entity/concept | Responsibility |
|---|---|
| CustomerIdentity | Maps Qontak integration/account identifiers to a customer |
| ConversationRoom | Stable customer room and link authorization context |
| ConversationSession | Distinct contact episodes tied to a fixed room |
| Message | Sender, content/media reference, order, timestamps and delivery state |
| ChatbotFlow / FlowVersion / Node / Edge | Draft/published definitions and runtime evaluation |
| ServiceCategory / OfficeHours | Specialization and schedule rules |
| AgentAssignment / Transfer | Current agent ownership and movement history |
| CannedResponse | Shortcuts, categories and active status |
| FormTemplate / FormVersion / FormSubmission | Definitions and customer-submitted data |
| Ticket / TicketAttachment | Ticket lifecycle, response metadata and evidence |
| WorkOrderEscalation | CRM ticket-to-HOME WO mapping and sync state |
| DeviceToken | Per-agent push delivery registration |
| IntegrationAttempt / OutboxEvent | Retry, reconciliation and delivery guarantees |

These are modeling candidates; exact relational design, cardinalities and retention periods should be decided in the technical specification.

---

## 8. Non-functional requirements and security

### 8.1 Explicit PRD requirements [PRD]

- Responsive real-time web chat and chatbot operation on mobile browsers.
- CRM service available across operating hours.
- Paginated historical chat sessions to reduce browser load.
- HTTPS/TLS communication, explicit customer T&C and privacy consent, personal session token.
- RBAC for internal agent versus admin/supervisor actions.
- Audit trail for critical configuration and escalation actions (scope ambiguity remains).

### 8.2 Engineering safeguards [Proposed]

- Issue opaque, unguessable, revocable session credentials; do not treat Qontak raw customer IDs as bearer credentials.
- Validate webhook signatures/authentication according to confirmed vendor capabilities; deduplicate repeated webhook events.
- Store attachments privately, use short-lived signed URLs, validate types/sizes and apply appropriate malware screening.
- Enforce authorization on every chat subscription and mutation.
- Implement message ordering/IDs, reconnect and re-fetch behavior; protect unsaved drafts during remote updates.
- Persist state before broadcasting canonical events; use retry-safe background jobs and idempotency where supported.
- Atomic assignment to avoid the same chat being allocated twice.
- Define transaction-safe handoff between MySQL persistence and event/queue publication (e.g. outbox approach where warranted).
- Define backups, log redaction, secrets handling, observability and failure recovery in implementation planning.

**[Open]** The original PRD provides qualitative performance/availability expectations, not measurable latency, uptime, retention or throughput targets. Do not invent numeric SLAs without stakeholder approval.

---

## 9. Delivery plan [PRD]

| Phase | Source target | Deliverable |
|---|---|---|
| Sprint 1 | 1 week | Qontak webhook; fixed customer room/session; customer chat; category selection and T&C |
| Sprint 2 | 1 week | Visual chatbot flow editor, supported nodes, settings, office-hours logic |
| Sprint 3 | 1 week | Round-Robin, transfer, canned responses, custom form builder |
| Sprint 4 | 1 week | HOME PIC/WO integration, status sync, SIT and UAT |
| Sprint 5 | Unspecified | Production deployment and initial observation |

**[Open]** This is the original planning estimate, not a validated commitment. The source also requires PWA/FCM, ticket lifecycle, security and operational reliability; their testing and ownership should be explicitly placed into the approved backlog.

---

## 10. Success criteria [PRD]

The original PRD targets:

1. **100%** of eligible opening contacts directed from WhatsApp to personal web live chat without exceeding the expected basic outgoing-message allocation.
2. **100%** of in-hours agent handovers distributed by the correct specialization and Round-Robin rules; outside-hours contacts receive the automated path.
3. **100%** of escalated tickets have valid mandatory PIC assignment and correctly synchronized HOME status.
4. **100%** of customer conversations satisfy the documented T&C and Privacy Policy consent gate before interaction proceeds.

**[Open] Measurement definitions:** Define the reporting denominator, test period, treatment of external-system downtime, and what counts as successful delivery. These percentages are source targets, not validated guarantees.

---

## 11. Open decisions / gaps before sign-off

| ID | Question requiring approval | Why it matters |
|---|---|---|
| O-01 | Is LDAP sign-in included in MVP despite centralized directory/SSO being listed Non-MVP? | Login and access delivery |
| O-02 | What minimal audit events are mandatory now versus comprehensive audit/reporting later? | Scope and compliance |
| O-03 | What is the expiration, revocation and recovery behavior for permanent customer chat links? | Account security |
| O-04 | How do Qontak `room_created`, fixed room, new session and historical sessions interact under duplicate or delayed webhooks? | Correct conversation identity |
| O-05 | What happens if all agents are disconnected, overloaded or unavailable during office hours despite no presence toggle? | Assignment failure behavior |
| O-06 | Are published chatbot/form versions immutable for running sessions or submitted historical forms? | Stable historical behavior |
| O-07 | What retries and idempotency provisions does HOME support, and by which mechanism does HOME send status updates? | Duplicate/lost Work Orders |
| O-08 | What storage limits, retention rules and permitted file types apply? | Security, storage and privacy |
| O-09 | How are Serwist's service worker and FCM messaging registered across target browsers, especially iOS? | Background notifications |
| O-10 | What quantitative latency, throughput, uptime and acceptance-test thresholds apply? | Measurable release readiness |
| O-11 | Which sprint implements ticket management, PWA/FCM, LDAP and end-to-end chat reliability? | Completeness of delivery planning |
| O-12 | What API credentials/contracts and webhook verification rules are available from Qontak and HOME? | Integration feasibility |

---

## 12. Document traceability

**Original source:** `1792726329_prd-internal-crm-customer-care-tong-tji-v10-1_I2EDrusF.pdf` — *Product Requirements Document (PRD), Customer Relationship Management — CRM Tong Tji, v1.0.0*, 22 pages.

- Original §§1–2 → goals, actors, scope, MVP boundaries.
- Original §§3.1–3.3 → Qontak integration, chat UI, customer identity and room lifecycle.
- Original §§3.4–3.6 → chatbot, office hours, Round-Robin, transfers, canned responses, PWA/FCM.
- Original §§3.7–3.10 → dynamic forms, tickets, HOME integration, LDAP/RBAC, reporting/audit.
- Original §3.11 → seven business flows.
- Original §§4–5 → cost rationale, non-functional requirements and privacy.
- Original §§6–7 → interface descriptions, integrations and original technology choices.
- Original §§8–9 → sprint plan and intended success criteria.

**Related project standards:** `docs/ARCHITECTURE.md` and `docs/UIUX.md`. The confirmed specialized stack replaces optional package exploration; it does **not** silently alter business requirements.

