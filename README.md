# Tong Tji Customer Care CRM (`tta-crm`)

A high-performance, real-time internal Customer Relationship Management (CRM) platform built for **Tong Tji** Customer Care operations. The system unifies omnichannel customer contact (WhatsApp entry via Mekari Qontak into web-chat), automated visual chatbot flows, multi-agent live chat workspaces, ticket lifecycles, and external HOME Work Order escalations into a single cohesive platform.

---

## 🚀 Key Features & Modules

### 1. Multi-Agent Live Chat Workspace (`/live-chat`)
* **Real-time 3-Column Interface:** Left conversation list (active, queue, resolved), center virtualized chat stream, and right customer context drawer (profile, active tickets, and escalation actions).
* **Responsive Mobile PWA:** Fully responsive layout with mobile slide-over drawers, touch-friendly headers, and compact indicators.
* **Agent Productivity Tools:** Canned responses (`/` shortcut), interactive form dispatching, image/document upload attachments, and agent-to-agent transfers.
* **Instant Notifications:** Real-time push notifications using Firebase Cloud Messaging (FCM) and Service Worker PWA support.

### 2. Chatbot Flow Canvas (`/chatbot`)
* **Visual Graph Editor:** Built on React Flow (`@xyflow/react`) with pan/zoom, interactive node connections, and live validation (detects orphans, dead-ends, and unhandled branches).
* **Rich Node Types:** Text (with dynamic variables), Media, Buttons, Lists, Custom Form triggers, and Branching conditions.
* **Draft vs. Published Versions:** Test flow changes in an interactive preview simulator before deploying to production.
* **Centralized Office Hours:** System-level office hours evaluation automatically executed when flows reach an `Assign` node.

### 3. Customer Support Tickets (`/tickets`)
* **Ticket Lifecycle Tracking:** Complete status progression: `New` ➔ `In Progress` ➔ `Escalated` ➔ `Resolved` ➔ `Closed`.
* **Category & SLA Prioritization:** Track product quality issues, tea house/restaurant complaints, and general inquiries with First Response Time (FRT) and Average Resolution Time (ART) tracking.
* **External HOME Escalation:** Seamless escalation to the Tong Tji HOME Work Order system with required Person-in-Charge (PIC) assignment and BullMQ retry queues.

### 4. Executive Analytics & Dashboard (`/`)
* **Real-time KPI Metrics:** Total volume, open tickets, resolution rate, and SLA adherence at a glance.
* **Daily Activity Trend:** Visual chart comparing incoming complaints vs. resolved tickets over customizable date ranges.
* **Agent Leaderboard:** Performance metrics, ticket handling volume, and active response tracking.

### 5. Settings & Administration (`/settings`)
* **Role-Based Access Control (RBAC):** Granular module-level permissions for Super Admins, Supervisors, and Agents.
* **User Management:** Support for local credentials and enterprise LDAP directory integration.
* **Office Hours Scheduler:** Define operational shifts (Mon–Sun) with automated after-hours responses.
* **Custom Form Builder:** Visual drag-and-drop form template builder with private evidence upload validation.
* **Audit & Integrations:** Live webhook logging and status monitors for Mekari Qontak and HOME integrations.

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Framework** | Next.js 16 (App Router), React 19, TypeScript |
| **Styling & UI** | Tailwind CSS v4, Radix UI Themes, Plus Jakarta Sans, Lucide React |
| **Flow Editor** | React Flow (`@xyflow/react`) |
| **Rich Text** | Tiptap Editor |
| **Database & ORM** | MySQL 8.x + Prisma ORM |
| **Cache & Queue** | Redis (`ioredis`) + BullMQ background workers |
| **Object Storage** | Private S3-compatible storage (MinIO / AWS S3) |
| **Real-time Sync** | Unified Single-Port Node.js HTTP + WebSocket server (`ws`) with Redis Pub/Sub relay |
| **External APIs** | Mekari Qontak (WhatsApp API), Tong Tji HOME API, OpenLDAP, Firebase (FCM) |

---

## 📋 Prerequisites

Before setting up the project, make sure you have the following installed on your machine or server:

* **Node.js:** `v20.x` or higher (LTS recommended)
* **Package Manager:** `pnpm` (`v9.x` or `v10.x`)
* **Database:** MySQL `v8.0+`
* **Cache & Queues:** Redis `v6.0+`
* **Object Storage (Optional for local testing):** MinIO or AWS S3 bucket

---

## ⚙️ Environment Configuration

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd tta-crm
   ```

2. Copy the example environment configuration:
   ```bash
   cp .env.example .env
   ```

3. Fill in the required environment variables in `.env`:
   ```dotenv
   # Application
   APP_NAME=TongTji-CRM
   APP_ENV=local
   APP_URL=http://localhost:3000
   SESSION_SECRET=generate-a-secure-random-32-byte-hex-string

   # Database (MySQL)
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=tta_crm
   DB_USERNAME=root
   DB_PASSWORD=your_mysql_password
   DATABASE_URL="mysql://root:your_mysql_password@127.0.0.1:3306/tta_crm?charset=utf8mb4"

   # Redis & Queues
   REDIS_HOST=127.0.0.1
   REDIS_PORT=6379
   REDIS_PASSWORD=

   # Real-Time WebSocket Gateway
   WS_HOST=0.0.0.0
   WS_PORT=3000
   ```

   > 💡 **Tip:** You can generate a cryptographically secure 32-byte session secret by running:
   > ```bash
   > pnpm run secret:generate
   > ```

---

## 📦 Installation & Database Setup

1. **Install dependencies:**
   ```bash
   pnpm install
   ```

2. **Run database migrations:**
   ```bash
   pnpm run prisma:migrate
   # or deploy existing migrations:
   pnpm run prisma:deploy
   ```

3. **Seed Default Roles, Permissions, and Admin Account:**
   ```bash
   pnpm run rbac:seed
   ```

   **Default Super Admin Credentials:**
   * **Username:** `admin`
   * **Password:** `admin123`
   * *(Change this password immediately in production via `/settings`)*

---

## 💻 Running the Application

### 1. Development Mode (`dev`)

In development, start the unified Next.js + WebSocket server:

```bash
pnpm dev
```
* The application will be accessible at: **`http://localhost:3000`**
* WebSocket gateway runs seamlessly on **`ws://localhost:3000/ws`**

To process background queue jobs (Qontak webhooks, FCM push notifications, HOME Work Order retries), run the BullMQ worker in a separate terminal:
```bash
pnpm run worker:dev
```

---

### 2. Production Mode (`prod`)

> The `main` branch is deployed with Docker. See [docs/DOCKER.md](docs/DOCKER.md). The steps below apply to servers without Docker.

To build and run the application in a production environment:

#### Step 1: Build the Application
```bash
pnpm run build
```
*(This command syncs database schema, applies pending Prisma migrations, generates Prisma Client, and compiles the Next.js production bundle)*

#### Step 2: Start the Production Server
```bash
pnpm start
```
By default, this launches `NODE_ENV=production node server.mjs` serving both the Next.js App Router and the unified WebSocket gateway on port `3000`.

#### Step 3: Start Production Workers (via Process Manager)
In production, run the BullMQ queue worker using a process supervisor like **PM2**:

```bash
# Example using PM2:
pm2 start server.mjs --name "tta-crm-web" --env NODE_ENV=production
pm2 start "pnpm exec tsx server/workers/index.ts" --name "tta-crm-worker"
```

---

## 📜 Available NPM Scripts

| Script | Description |
|---|---|
| `pnpm dev` | Starts the unified Next.js + WebSocket server in development mode |
| `pnpm build` | Deploys migrations, compiles Next.js bundle, and runs pre-build checks |
| `pnpm start` | Runs the unified production server (`server.mjs`) |
| `pnpm worker:dev` | Runs the BullMQ background worker daemon |
| `pnpm run rbac:seed` | Seeds default roles, system permissions, and initial admin account |
| `pnpm run prisma:migrate` | Runs database migrations in development mode |
| `pnpm run prisma:deploy` | Deploys migrations against production/staging database |
| `pnpm run prisma:studio` | Opens Prisma Studio UI for database inspection |
| `pnpm run secret:generate`| Generates a cryptographically strong 32-byte hex secret for `SESSION_SECRET` |
| `pnpm run ldap:test` | Tests LDAP connection and bind credentials |
| `pnpm qontak:webhook:test` | Checks the CRM webhook endpoint without DB writes (`--url <base>` to choose the target) |
| `pnpm qontak:send:test --room-id <id> --channel <wa\|whatsapp\|wa_cloud>` | Sends a **real** message with the app's Qontak code and shows the endpoint and response |
| `pnpm qontak:resolve:test --room-id <id>` | **Really** resolves the Qontak room with the app's code and shows the endpoint and response |

---

## 🔒 Security & Best Practices

* **Opaque Session Tokens:** Customer chat links use high-entropy, unguessable tokens (`ConversationSession.sessionToken`). Raw Qontak room IDs are never exposed as bearer authentication credentials.
* **Role-Based Access Control:** All server actions and API route handlers authorize requests on the server against MySQL roles and permissions. Client UI visibility is never treated as a security boundary.
* **Storage Isolation:** All customer complaint attachments and media files are stored securely in private S3 buckets and accessed only via short-lived signed URLs generated on-demand.
