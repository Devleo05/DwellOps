# DwellOps

DwellOps is a MERN maintenance request tracker for tenants and managers in small residential buildings. Tenants submit and track repair tickets with live duplicate alerts, while managers triage, assign, enforce status transitions, and measure resolution turnaround.

![DwellOps Manager Dashboard showing status counts, average resolution hours, and oldest unresolved requests](docs/assets/06-manager-dashboard.png)

[Problem](#problem) | [Solution](#solution) | [Quick start](#quick-start) | [Architecture](#architecture) | [Testing](#testing) | [Limitations](#known-limitations)

## Problem

Small residential buildings often track repairs over phone and chat, causing lost tickets with no audit trail, no tenant visibility into progress, duplicate reports for shared issues, and no manager view of backlog age or turnaround time. Ad hoc channels fail because they lack enforced state transitions, role isolation, and queryable history.

## Solution

DwellOps replaces informal tracking with a layered Express/MongoDB API and a role-aware React SPA. It enforces tenant/manager access boundaries, atomic non-skipping status transitions with history, MongoDB text-indexed duplicate lookup across open tickets, and a manager dashboard aggregation pipeline.

## Features and Guarantees

| Capability | How it works | Source |
|------------|--------------|--------|
| Role-based auth | `bcryptjs` hashes, expiring JWTs, `authenticate` and `requireRole` guards | [auth.js](server/middleware/auth.js) |
| Tenant isolation | Tenants list, view, edit, and delete only own `Open` tickets (`403`/`409`) | [request.service.js](server/services/request.service.js) |
| Atomic workflow | `findOneAndUpdate` on expected status (`409` on race), `Closed` read-only | [request.service.js](server/services/request.service.js) |
| Duplicate detection | `$text` index on `(title, description)`, `Open` only, tenant field scrubbing | [Request.js](server/models/Request.js) |
| Manager dashboard | Aggregation: status counts, 5 oldest unresolved, avg Open-to-Resolved hours | [dashboard.service.js](server/services/dashboard.service.js) |
| Uniform errors | Central `AppError` and `errorHandler` returning `{ error: { code, message, details } }` | [errorHandler.js](server/middleware/errorHandler.js) |

## Architecture

The React Vite client (`client/`) proxies `/api` requests with Bearer JWT headers to the Express API (`server/`), which follows `routes -> controllers -> services -> models` over MongoDB. Detailed layer diagrams, sequence/state machines, security tradeoffs, and test traceability are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
  Tenant["Tenant Browser"] --> Client["React SPA (Vite)"]
  Manager["Manager Browser"] --> Client
  Client -->|"HTTPS fonts"| Fonts["Google Fonts"]
  Client -->|"/api JSON + Bearer JWT"| API["Express REST API"]
  API -->|"Mongoose"| DB[("MongoDB")]
```

## Quick start

Prerequisites: Node.js 18+ and MongoDB running on `127.0.0.1:27017` (or a MongoDB Atlas URI in `server/.env`).

```bash
cd server && cp .env.example .env && npm install && npm run seed && npm run dev
cd client && cp .env.example .env && npm install && npm run dev
```

Expected output: server logs `Connected to MongoDB` and `DwellOps API listening on port 5001`; `npm run seed` logs `Seeded 4 users and 7 maintenance requests.`; client serves `http://localhost:5173`.
Demo accounts (`password123`): tenant `alice@dwellops.dev` or `bob@dwellops.dev`; manager `priya@dwellops.dev` or `david@dwellops.dev`.

## Testing

```bash
cd server && npm test
```

Measured result: 6 test suites passed, 39 tests passed (`health`, `auth`, `requests`, `workflow`, `similar`, `dashboard`) using Jest, Supertest, and `mongodb-memory-server`.

## Screenshots

Capture details and seeded states are documented in [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md).

| Screen | Dark Mode | Light Mode |
|--------|-----------|------------|
| Login | ![Login dark](docs/assets/01-login.png) | ![Login light](docs/assets/09-login-light.png) |
| Register | ![Register dark](docs/assets/02-register.png) | ![Register light](docs/assets/10-register-light.png) |
| Request List (Filtered) | ![Request list dark](docs/assets/03-requests-list.png) | ![Request list light](docs/assets/11-requests-list-light.png) |
| Create + Duplicate Alert | ![Create form dark](docs/assets/04-create-validation-and-similar.png) | ![Create form light](docs/assets/07-create-light.png) |
| Request Detail | ![Request detail dark](docs/assets/05-request-detail.png) | ![Request detail light](docs/assets/12-request-detail-light.png) |
| Manager Dashboard | ![Manager dashboard dark](docs/assets/06-manager-dashboard.png) | ![Manager dashboard light](docs/assets/08-manager-dashboard-light.png) |

## Known limitations

- No email/push notifications, real-time WebSockets, file uploads, password reset, SLA timers, multi-building support, soft deletes, or CSV/PDF exports.
- Manager UI supports self-assignment and unassignment only (assigning another manager requires the API directly).
- JWTs are stored in `localStorage` without a server-side revocation list or auth endpoint rate limiting.
- No automated frontend unit or E2E test suite (verified via `cd client && npm run lint && npm run build`).
- Reopened tickets not yet re-resolved still match `statusHistory.to: 'Resolved'` in dashboard averages.

## AI usage disclosure

<!-- Replace with 3 to 5 verified AI/Code0 entries from your session log -->
| Task | Tool / Assistance | Independent Verification | Outcome |
|------|-------------------|--------------------------|---------|
| _Add task_ | _How AI assisted_ | _Tests/checks you ran_ | _Final result_ |
