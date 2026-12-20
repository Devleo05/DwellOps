# DwellOps

DwellOps is a MERN maintenance request tracker for tenants and managers in small residential buildings. Tenants submit and track repair tickets with live duplicate alerts, while managers triage, assign, enforce status transitions, and measure resolution turnaround.

![DwellOps Manager Dashboard in light mode showing status counts, average resolution hours, and oldest unresolved requests](docs/assets/08-manager-dashboard-light.png)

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

## Tech stack

- **Frontend:** React 19, Vite 6, React Router 7, plain CSS design tokens, zero-dependency SVG icons
- **Backend:** Node.js 18+ (ESM), Express 4, Mongoose 8, JWT, `bcryptjs`, `express-validator`, `helmet`, `cors`
- **Database:** MongoDB 7 (unique, single-field, and compound `$text` indexes; aggregation pipeline)
- **Testing & Quality:** Jest, Supertest, `mongodb-memory-server`, ESLint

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
cd server && npm test -- --coverage
```

Measured result: 8 test suites passed, 48 tests passed (`health`, `auth`, `requests`, `workflow`, `similar`, `dashboard`, `rateLimit`, `errorHandler`). Coverage: overall 91.66% statements / 92.57% lines; `server/services` 91.89% statements / 93.00% lines / 100% functions; `server/middleware` 89.47% statements / 90.27% lines / 100% functions.

## Screenshots

Capture details and seeded states are documented in [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md).

![Login screen in light mode with email, password, and demo credentials](docs/assets/09-login-light.png)
![Register screen in dark mode with name, email, password, and role selector](docs/assets/02-register.png)
![Request list in light mode with active Open status filter and badges](docs/assets/11-requests-list-light.png)
![Create request form in dark mode showing validation error and live similar open requests panel](docs/assets/04-create-validation-and-similar.png)
![Request detail in light mode showing manager controls, comments, and chronological status timeline](docs/assets/12-request-detail-light.png)
![Manager dashboard in dark mode showing status count cards, average Open-to-Resolved hours, and 5 oldest unresolved tickets](docs/assets/06-manager-dashboard.png)

## Known limitations

- No email/push notifications, real-time WebSockets, file uploads, password reset, SLA timers, multi-building support, soft deletes, or CSV/PDF exports.
- Manager UI supports self-assignment and unassignment only (assigning another manager requires the API directly).
- JWTs are stored in `localStorage` without a server-side revocation list; auth rate limiting is in-memory per process.
- No automated frontend unit or E2E test suite (verified via `cd client && npm run lint && npm run build`).

## AI development experience (Code0)

Code0 (VS Code extension) was used as a scoped pair programmer guided by project architecture and git rules: each task was isolated on a feature branch, limited to a clear objective, and independently verified by running Jest coverage suites, ESLint, Vite builds, and manual browser checks before committing.

| Task | How Code0 Helped | Independent Verification | Outcome |
|------|------------------|--------------------------|---------|
| Submission polish audit | Checked branch state, README cap, and missing assets without fabricating links | 39/39 Jest tests, ESLint, Vite build, `wc -l README.md` | Identified missing PNGs cleanly |
| Auth rate limiter tests | Added `skipInTest` flag and 4 Supertest cases for 429 and window reset | 7 suites / 44 tests passing; `rateLimit.js` 88.23% lines; lint | Committed (`affae3a`) |
| Central errorHandler tests | Built minimal Express harness testing ValidationError, CastError, 11000, 500 | 8 suites / 48 tests; `errorHandler.js` 94.73% lines; lint | Committed (`65af27b`) |
| Tech stack and docs sync | Added Tech stack, Code0 summary, and synced ARCHITECTURE.md metrics | 48/48 tests, ESLint, Vite build, `wc -l README.md`, link check | Final submission PR |
