# DwellOps

Maintenance request tracker for small residential buildings. Tenants report
issues without duplicating existing open tickets, and building managers triage,
assign, track status history, and measure turnaround time from one dashboard.

*Built as a full-stack MERN technical assessment for FriggaClouds.*

## Key Highlights

| Capability | Approach | Source |
|------------|----------|--------|
| Role-based Auth | JWT + bcrypt (`tenant`, `manager`), route & role guards | [auth.js](server/middleware/auth.js), [useAuth.jsx](client/src/hooks/useAuth.jsx) |
| Atomic Workflow | `findOneAndUpdate` on expected status (`409` on race) + audit history | [request.service.js](server/services/request.service.js) |
| Duplicate Detection | MongoDB text index on `(title, description)`, Open-only, role-scoped fields | [Request.js](server/models/Request.js), [CreateRequestPage.jsx](client/src/pages/CreateRequestPage.jsx) |
| Manager Dashboard | MongoDB aggregation: status counts, 5 oldest unresolved, avg Open->Resolved | [dashboard.service.js](server/services/dashboard.service.js), [DashboardPage.jsx](client/src/pages/DashboardPage.jsx) |
| Consistent Errors | Central `AppError` + Express error middleware (`{ error: { code, message, details } }`) | [errorHandler.js](server/middleware/errorHandler.js) |

## Tech Stack & Architecture

- **Frontend:** React 19 (Vite), React Router (`client/src/{api,components,pages,hooks}`)
- **Backend:** Node.js 18+ (ESM), Express.js, Mongoose (`server/{config,models,routes,controllers,services,middleware}`)
- **Database:** MongoDB 7+ (text + status + createdBy indexes, aggregation pipeline)
- **Testing & Quality:** Jest, Supertest, `mongodb-memory-server`, ESLint

## Quick Start

### Prerequisites
- Node.js 18+
- MongoDB running locally on `127.0.0.1:27017` (or a MongoDB Atlas URI)

### 1. Configure & Seed Backend
```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

### 2. Run Frontend
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` to `http://localhost:5001`.

### Seeded Demo Accounts (password: `password123`)

| Role | Email |
|------|-------|
| Tenant | `alice@dwellops.dev`, `bob@dwellops.dev` |
| Manager | `priya@dwellops.dev`, `david@dwellops.dev` |

## Workflows & Screens

- **Login / Register:** Inline + server validation, JWT persistence across refresh, role-based redirects.
- **Request List:** Filter by `status`, `priority`, `category` with pagination; tenants see only their own requests.
- **Create Request (Tenant):** Live debounced **Similar Open Requests** panel alerts tenants to existing open issues without leaking other tenants' descriptions or identities.
- **Request Detail:** Chronological `statusHistory` timeline, comments (read-only once `Closed`), tenant edit/delete while `Open`, and manager controls (transition status, priority, assign/unassign).
- **Manager Dashboard:** Status count cards, average Open-to-Resolved hours, and 5 oldest unresolved requests with age.

## API Overview

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api/health` | Public | Health check |
| POST | `/api/auth/register` | Public | Register `tenant` or `manager` |
| POST | `/api/auth/login` | Public | Login and issue JWT |
| GET | `/api/auth/me` | Authenticated | Current user profile |
| GET | `/api/requests` | Authenticated | Filtered, paginated list |
| POST | `/api/requests` | Tenant | Create `Open` request |
| GET | `/api/requests/similar?q=` | Authenticated | Similar `Open` requests |
| GET / PATCH / DELETE | `/api/requests/:id` | Owner / Manager | Read, update, or hard-delete |
| PATCH | `/api/requests/:id/status` | Manager | Atomic status transition |
| POST | `/api/requests/:id/comments` | Owner / Manager | Add comment (blocked if `Closed`) |
| GET | `/api/dashboard` | Manager | Backlog counts, oldest 5, avg resolution |

## Testing & Verification

```bash
cd server && npm test && npm run lint
cd client && npm run lint && npm run build
```

- **Backend suite:** 6 test files, **39/39 tests passing** (`health`, `auth`, `requests`, `workflow` including concurrent race `200`/`409`, `similar` tenant field-exposure checks, and `dashboard` hand-verified aggregation average).

## Known Limitations (Out of Scope)

- No email/push notifications or real-time WebSocket updates
- No photo/file uploads, password reset flow, or SLA timers
- Single-building scope, hard deletes (no soft-delete archive), and no CSV/PDF exports
