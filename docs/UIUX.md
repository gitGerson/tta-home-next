# UI/UX Design Standards

> A reusable, domain-neutral UI/UX guideline for modern Next.js applications using **Radix UI**, **Plus Jakarta Sans**, and the project's **existing color palette**.

**Status:** Design and implementation guideline  
**Scope:** Visual language, reusable components, interaction patterns, responsive behavior, accessibility, and mandatory WebSocket-based real-time interaction standards.  
**Out of scope:** Business logic, database design, domain workflows, authorization rules, or product-specific screen structures.

---

## 1. Core philosophy

**Calm interface. Clear hierarchy. Predictable interaction.**

- Minimalism is a usability choice, not an instruction to hide features.
- Use intentional whitespace to establish grouping and priority.
- Prefer recognizable UI patterns over unusual interactions.
- Make the primary action visually distinct without overwhelming the screen.
- Keep secondary actions accessible but quieter.
- Use progressive disclosure to reduce initial complexity.
- Preserve user context during focused tasks: inline editing, a popover, or a dialog may be better than a route change.
- Prefer stable layouts, consistent feedback, and recoverable actions.
- Support keyboard, pointer, touch, and assistive technology.
- Avoid embedding any product-domain assumptions into shared UI components.

These standards guide default decisions, not rigid restrictions. Choose the interaction that best fits the user's task.

## 2. Design foundations

### 2.1 Spacing, whitespace, and density

Use a **4px spacing scale**, with preferred increments of `4, 8, 12, 16, 24, 32, 48, 64` pixels.

| Context | Default guidance |
| --- | --- |
| Label to input | 6–8px |
| Related fields or controls | 12–16px |
| Separate content sections | 24–32px |
| Card padding | 12–16px |
| Dialog padding | 24px desktop / 16px mobile |
| Standard control height | 36–44px on desktop |
| Touch target | At least 44×44px where practical |
| Reading content | Constrain line length; avoid excessively wide paragraphs |
| Dense data interfaces | Use a deliberate compact variant, not ad-hoc smaller spacing |

Use proximity before adding borders. Avoid filling unused space with decorative cards. Different screen types may require different densities; do not force a single grid or layout across the application.

### 2.2 Color palette and theme preservation

**Keep the existing project color palette. Do not introduce a new palette merely because the component foundation or font changes.**

- Reuse current color values for primary actions, backgrounds, surfaces, text, borders, and feedback states.
- Keep a central semantic token layer; component code must refer to tokens rather than scattered literal color values.
- Preserve the visual identity of both light and dark themes, where already supported.
- Add missing semantic tokens by mapping them to existing palette values where appropriate.
- Do not introduce a new accent, gradient, saturation scale, or branded color without an explicit design decision.
- Test foreground/background combinations for WCAG 2.2 AA contrast; preserve palette identity while correcting inaccessible pairings if needed.
- Do not communicate status through color alone.

Suggested **semantic token names** (names are not new color values):

```css
/* Map these aliases to the project's EXISTING color values.
   These declarations describe the interface contract, not a new palette. */
:root {
  --background: /* existing background */;
  --foreground: /* existing text */;
  --surface: /* existing surface */;
  --surface-foreground: /* existing surface text */;
  --primary: /* existing primary */;
  --primary-foreground: /* existing primary text */;
  --muted: /* existing muted surface */;
  --muted-foreground: /* existing secondary text */;
  --border: /* existing border */;
  --ring: /* existing focus ring */;
  --destructive: /* existing destructive */;
  --success: /* existing success */;
  --warning: /* existing warning */;
}
```

> The uploaded guideline lists semantic tokens but no literal palette values. When applying this file to a repository, inspect its existing theme variables before making any color changes. The snippet above is conceptual and is **not** meant to be pasted into production CSS unchanged.

### 2.3 Typography: Plus Jakarta Sans

**Primary UI font: Plus Jakarta Sans.** Use it across navigation, body text, inputs, menus, tables, dialogs, and headings.

- Load the font centrally; for Next.js, prefer `next/font/google` where compatible with project constraints.
- Use a system sans-serif fallback.
- Default to regular or medium weight for most UI text; use semibold for hierarchy and emphasis.
- Avoid using weight 700+ throughout the interface.
- Prefer consistent line heights and a modest type scale over many arbitrary font sizes.
- Keep labels legible and never use tiny or low-contrast text as the sole means of de-emphasis.
- Use tabular numerals for numeric columns, totals, counters, and dates where alignment improves readability.

| Usage | Suggested size / weight |
| --- | --- |
| Page heading | 24–30px / semibold |
| Section heading | 18–20px / semibold |
| Component title | 15–16px / medium–semibold |
| Body | 14–16px / regular |
| Form label | 13–14px / medium |
| Supporting text | 12–14px / regular |
| Button | 13–14px / medium |

These are defaults, not product-specific requirements. Maintain readable sizing on small screens and at browser zoom.

Example font setup:

```tsx
// app/layout.tsx — adapt to the repository's existing layout and CSS.
import { Plus_Jakarta_Sans } from "next/font/google";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body>{children}</body>
    </html>
  );
}
```

Set the application's default `font-family` to `var(--font-jakarta), sans-serif` through its existing stylesheet or Tailwind theme; do not overwrite its color tokens.

### 2.4 Shape, elevation, and borders

- Use a consistent control radius, usually within 6–10px; respect an existing project radius token if one exists.
- Prefer subtle borders and surface differences to heavy shadows.
- Reserve elevation for overlays, floating menus, and elements that genuinely sit above content.
- Avoid prominent decorative gradients, unnecessary outlines, and inconsistent corner radii.

### 2.5 Icons and motion

- Prefer **Lucide React** for consistent icon style.
- Pair unfamiliar icon actions with text labels or accessible names.
- Keep ordinary transitions around 120–220ms when animation adds clarity.
- Animate purposeful state changes, not every rerender or data refresh.
- Honor `prefers-reduced-motion` for all nonessential animations.

## 3. UI foundation and component ownership

### 3.1 Preferred foundation

| Concern | Standard |
| --- | --- |
| Framework | Next.js / React |
| Accessible components | **Radix UI primitives** |
| Component styling | Tailwind CSS 4 + existing CSS theme variables |
| Typography | **Plus Jakarta Sans** |
| Icons | Lucide React |
| Forms | Native fields or React Hook Form + Zod, when needed |
| Structured tables | Native table or TanStack Table, when needed |
| Notifications | Shared toast component; Sonner is optional |
| Animation | CSS first; Motion only when useful |
| Server-state caching | Choose only when required by application complexity |

**Radix UI is the chosen accessible primitive layer.** Do not introduce Base UI as a second primitive system. shadcn/ui is **not a required component foundation**; if used for owned/styled components, ensure they use Radix-based primitives and respect the existing theme.

Radix supplies behavior and accessibility, not a prescribed visual identity. Shared wrappers own the appearance, spacing, sizing, and variants. Verify current package names and APIs before installation or implementation.

### 3.2 Component construction rules

- Reuse existing components before creating new ones.
- Prefer small components with explicit props and composition over one giant component with many configuration flags.
- Separate **primitives**, **styled shared components**, and **feature-specific assemblies**.
- Keep reusable components presentation-oriented; avoid database access and hidden network requests inside them.
- Expose controlled and uncontrolled usage only where actually useful.
- Keep focus, hover, active, disabled, pending, invalid, and empty states consistent.
- Define accessible labels and feedback as part of the component contract.
- Use variants sparingly: default, secondary, outline, ghost, destructive, plus sizes where justified.

### 3.3 Suggested domain-neutral component organization

```text
components/
  ui/                 # Radix-based styled controls and primitives
  layout/             # Container, Stack, Grid, Header, Sidebar, AppShell
  typography/         # Heading, Text, Label, Caption
  forms/              # FormField, InputGroup, InlineEdit, SearchField
  overlays/           # AppDialog, FormDialog, ConfirmDialog, Drawer
  navigation/         # Tabs, Breadcrumbs, NavigationMenu
  data-display/       # DataTable, Badge, Avatar, Card, Stat
  feedback/           # EmptyState, LoadingState, ErrorState, Toast
  realtime/           # ConnectionIndicator, SyncIndicator, PresenceHint
```

The folder structure is illustrative. Match the project's established conventions rather than reorganizing a working codebase to copy this tree.

## 4. Interaction surface selection

Choose surfaces based on user intent rather than specific application features.

| Interaction | Preferred pattern |
| --- | --- |
| Small direct value change | Inline editing |
| Lightweight selection or options | Popover, dropdown menu, select |
| Contextual explanation | Tooltip (supplementary only) |
| Short, focused creation or editing | Dialog |
| Detailed but bounded interaction | Large dialog or responsive drawer |
| Long, multi-stage flow | Dedicated page or step-based workflow |
| Irreversible or high-impact choice | Alert dialog |
| Persistent navigation and exploration | Main page, tabs, or sidebar |
| Bulk operations or complex datasets | Full-page workspace or table |

**Modal-oriented, not modal-only.** Modal usage is a preference when it reduces navigation and preserves context. Do not force long workflows or large data workspaces into dialogs.

## 5. Dialogs, popovers, and overlays

### 5.1 Shared overlay variants

- `AppDialog`: reusable dialog structure for short and medium interactions.
- `FormDialog`: form interaction with validation, pending state, and unsaved-change protection.
- `DetailDialog`: extended contextual details, optionally with internal sections.
- `ConfirmDialog`: a high-impact confirmation using Radix Alert Dialog semantics.
- `ResponsiveDialog`: dialog that adapts to a fuller mobile presentation when needed.
- `AppPopover`: compact anchored content, never a substitute for a full workflow.

Implement as **compositions of Radix UI primitives**. Avoid parallel or custom competing focus-trap systems.

### 5.2 Overlay behavior

1. Use a meaningful title and appropriate accessible description.
2. Focus useful content on open and restore focus to the trigger on close where possible.
3. Keep keyboard navigation and `Escape` behavior consistent with the interaction's risk.
4. Never silently discard edited data after outside click or dismissal.
5. Make the primary action apparent, typically at the lower right of a form dialog.
6. Scroll the content region of long dialogs; keep essential actions reachable.
7. Avoid nested dialogs; use a popover, swap content, or navigate for deeper work.
8. Do not steal focus, close an overlay, or reset scroll from unrelated asynchronous updates.
9. Make background content inert while a modal dialog is open.
10. Adapt widths and footer layout for narrow screens and safe areas.
11. Prevent duplicate submissions and communicate persistence accurately.
12. Only ask for discard confirmation when unsaved changes would actually be lost.

Typical form states: `idle → dirty → validating → submitting → success | error`. Add `offline` or `conflict` only when relevant.

## 6. Forms and data entry

- Place visible labels with inputs; placeholders are examples, not labels.
- Group related fields with clear spacing and headings.
- Show validation close to the relevant field, in descriptive language.
- Validate at a useful time; avoid aggressive error messages while users are still typing.
- Indicate required fields consistently.
- Use appropriate input types, autocomplete, and keyboard behavior.
- Provide pending feedback and disable repeat submit attempts while submitting.
- Preserve entered values when recoverable errors occur.
- Distinguish disabled, read-only, optional, and unavailable states.
- Use confirmation only for genuinely high-impact actions.

## 7. Layout and responsive behavior

- Treat mobile, tablet, and desktop as different available spaces, not different visual identities.
- Prefer flexible containers and intrinsic sizing over fixed widths.
- Keep reading content constrained while letting genuinely spatial interfaces expand.
- Make navigation adapt without hiding primary actions.
- Ensure dialogs, forms, tables, and menus remain operable without horizontal page overflow.
- Use intentional table overflow or alternate compact presentation when necessary; do not truncate essential data without a way to access it.
- Maintain consistent density, type hierarchy, and palette across breakpoints.
- Test keyboard use, browser zoom, touch operation, and reduced-motion settings.

## 8. Feedback and asynchronous UI

Define meaningful states for components that read or change data:

| State | UX response |
| --- | --- |
| Loading | Local indicator or skeleton when structure benefits from it |
| Empty | Explain the absence of content and offer an action when appropriate |
| Pending mutation | Inline saving/progress state near the affected element |
| Success | Update the UI; use a toast only when useful |
| Error | Clear explanation and recoverable retry or next action |
| Offline | Communicate the limitation without pretending the operation succeeded |
| Conflict | Preserve user input and offer safe resolution choices |

Avoid global spinners for small local actions, toast spam, and layout shifts. Never present an optimistic change as definitively saved until the authoritative write succeeds.

## 9. Mandatory WebSocket real-time UX standard

**WebSocket-based synchronization is a required architectural and UX pattern.** Every application built under this guideline must define, implement, and test its WebSocket connection lifecycle and event-handling contract. Individual screens do not need to display live changes unless they consume synchronized data, but they must not implement a competing real-time mechanism without an explicit exception.

### 9.1 Transport and ownership

- Browser clients use the **native WebSocket API**; **uWebSockets.js** is the preferred server-side WebSocket implementation for the Next.js/Node.js stack.
- Run the WebSocket server in a compatible, long-lived Node.js process. Do not assume serverless Next.js route handlers support persistent WebSocket upgrades.
- A reverse proxy may expose HTTP and WebSocket traffic under one public origin, but deployment ports and proxy paths depend on the actual server configuration.
- Place connection handling, event validation, subscriptions, reconnect logic, and server-state reconciliation in a shared real-time layer. **Presentational components must not open ad-hoc WebSocket connections.**
- The WebSocket server transports notifications and authorized events; durable persistence remains the system of record.
- Authenticate connections and authorize subscriptions and writes. Require WSS in production, validate origins and payloads, and enforce rate limits and payload-size limits.
- If running multiple gateway instances, use a coordinated publish/subscribe mechanism rather than assuming one process's in-memory subscriptions reach all clients.

### 9.2 Standard UX behavior

- Apply unrelated remote changes quietly; avoid notifications for routine background synchronization.
- **Never overwrite active edits**, unexpectedly dismiss dialogs, steal focus, reset scroll, or disrupt in-progress user interactions because an event arrived.
- If remote changes conflict with an active draft, preserve local input and show a contextual review/reload/resolve choice.
- Render a subtle connection indicator when disconnected or stale data affects the user's decisions; do not display persistent status noise while synchronized.
- Reflect pending saves locally. Only indicate a committed result after server acknowledgement or authoritative state reconciliation.
- Treat presence and collaborative editing hints as optional visual features, not as prerequisites for the required WebSocket infrastructure.

### 9.3 Event contract

Use validated, typed, versioned events. A recommended generic envelope is:

```ts
type RealtimeEvent<T = unknown> = {
  eventId: string;      // unique event identifier for deduplication
  type: string;         // generic event name, e.g. "entity.updated"
  scope: string;        // authorized subscription scope
  entityId?: string;
  revision: number;     // monotonically increasing within its scope/entity
  occurredAt: string;   // ISO 8601 timestamp
  operationId?: string; // correlates with originating mutation
  payload: T;           // minimal authorized and validated data
};
```

- Use `eventId` to deduplicate received messages and `revision` to detect stale, missing, or out-of-order updates.
- Keep event payloads small, schema-validated, and scoped to what the recipient is authorized to access.
- Do not use event receipt alone as proof that a data mutation was committed.

### 9.4 Mutation, acknowledgement, and reconciliation

1. A user initiates an action; the UI may show a clearly pending optimistic state.
2. The client submits an authorized mutation with a unique `operationId` and expected revision when applicable.
3. The server validates, persists, and acknowledges the accepted result, then broadcasts the canonical change.
4. The originating client matches the acknowledgement or event to its pending operation, avoiding double application.
5. Other subscribed clients apply the event if its revision is newer and contiguous.
6. On rejected writes, conflicts, gaps, or timeouts, reconcile with an authoritative snapshot and preserve recoverable user input.

Define an explicit conflict policy for concurrent edits. Do not silently replace an active form draft with remote values.

### 9.5 Connection lifecycle

| State | Required behavior |
| --- | --- |
| Connected and synchronized | Quiet UI; optional status available on demand |
| Connecting / reconnecting | Non-blocking hint when live freshness matters |
| Offline | Clearly distinguish unsynchronized data from confirmed state |
| Local mutation pending | Inline saving/syncing feedback |
| Write acknowledged | Remove pending state and reflect authoritative result |
| Conflict | Preserve local edits and provide an actionable recovery path |
| Missed events / stale revision | Re-fetch snapshot or replay missing events if supported |

- Reconnect using bounded exponential backoff with jitter.
- Reauthenticate and re-establish authorized subscriptions after reconnection.
- Refresh snapshots or retrieve missed events before declaring the local view synchronized.
- Clean up listeners and subscriptions on unmount, scope changes, and disconnects.
- Handle backpressure and slow consumers; recover via authoritative snapshots when replay cannot be guaranteed.
- Do not promise offline writes without implementing a durable queue and conflict handling.
- Throttle or coalesce high-frequency signals; do not broadcast every pointer movement or keystroke by default.

### 9.6 Separation of concerns

```text
UI components (Radix-based)
        ↓
UI state / server-state cache
        ↕
Shared real-time client (native WebSocket)
        ↕
WebSocket gateway (uWebSockets.js, Node.js)
        ↕
Authorized backend services + persistent storage
```

This architecture describes responsibilities, not a mandatory repository folder layout. Reuse the project's existing services and infrastructure when they already satisfy the contract.

## 10. Accessibility baseline

- Meet WCAG 2.2 AA where applicable, including readable contrast and visible focus.
- Ensure forms, controls, dialogs, menus, and navigation operate via keyboard.
- Use Radix semantics and focus management correctly; do not remove them for aesthetics.
- Give icon-only controls accessible labels and meaningful tooltips where helpful.
- Use semantic headings, form labels, and error announcements.
- Support touch without hover dependence.
- Respect zoom, responsive reflow, reduced motion, and high contrast.
- Check that interactive elements are not obscured by sticky content or overlays.
- Test actual flows, not just component appearance.

## 11. Definition of done

- [ ] Design follows minimalist whitespace and hierarchy principles.
- [ ] Existing palette and semantic theme tokens are reused.
- [ ] Plus Jakarta Sans is consistently applied, including dialogs and form controls.
- [ ] Radix UI is the primitive foundation for relevant accessible interactions.
- [ ] Shared controls have consistent sizes, radius, variants, and states.
- [ ] Main actions are discoverable; secondary actions do not compete visually.
- [ ] Dialogs preserve focus, state, and user intent.
- [ ] Form errors and asynchronous feedback are accurate and recoverable.
- [ ] Responsive and keyboard interactions are usable.
- [ ] Contrast, screen-reader semantics, and reduced-motion support are verified.
- [ ] WebSocket synchronization, event deduplication, reconnection, and conflict recovery follow Section 9.
- [ ] No business-domain logic has been added to generic shared components.

## 12. Instructions for implementation agents

1. Treat this file as the default visual and interaction standard, unless explicit requirements override it.
2. **Preserve the repository's existing colors and theme variables**. Do not invent or silently substitute a new palette.
3. Apply **Plus Jakarta Sans** as the primary interface font without changing unrelated application behavior.
4. Prefer **Radix UI primitives** and established shared wrappers; do not install a second primitive framework.
5. Use Tailwind and semantic tokens rather than arbitrary repeated CSS values.
6. Favor composition, accessibility, and simple component APIs.
7. Be modal-oriented where it preserves context, but use pages and inline interactions when better.
8. **Implement WebSocket synchronization as mandatory infrastructure**; use the shared client, authoritative server revisions, and reconnection/reconciliation rules in Section 9.
9. Keep examples and shared component contracts domain-neutral.
10. Avoid unnecessary package installation and refactoring unrelated to the current task.
11. Validate loading, empty, error, mobile, keyboard, and unsaved-change cases before finishing a feature.
12. If an existing palette value, theme mode, component API, or implementation decision is not specified here, inspect the project rather than guessing.

---

**Design principle:** A quiet interface when everything works, and clear guidance when user action is needed.
