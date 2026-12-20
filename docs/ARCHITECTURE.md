# DwellOps Architecture

## 1. Purpose and Scope of This Document

This document describes the implemented architecture, data model, workflows, security controls, concurrency guarantees, and test traceability of DwellOps, a MERN maintenance request tracker for small residential buildings. Every statement is derived from tracked source files in `server/` and `client/`.

Implemented scope includes role-based authentication (`tenant`, `manager`), auth rate limiting, maintenance request CRUD with filtering and pagination, atomic status transitions with history, manager assignment, comments with `Closed` read-only enforcement, text-indexed duplicate detection on open tickets, manager dashboard aggregation, a React SPA with light/dark theming, a MongoDB seed script, and 6 Jest/Supertest API test suites.

Deliberately out of scope: email/SMS/push notifications, file uploads, real-time WebSocket updates, password reset, SLA timers, multi-building tenancy, soft deletes, and CSV/PDF exports.

Source: `README.md`, `server/app.js`, `client/src/App.jsx`.

## 2. Problem Statement

Tenants and building managers in small residential buildings coordinate maintenance repairs (plumbing, electrical, HVAC, appliance, and general issues) through phone calls and informal chat. This creates four observable failure modes:

1. Lost or untracked tickets with no audit record of status changes or timestamps.
2. No tenant visibility into repair progress, causing repeated manual follow-ups.
3. Duplicate reports for shared building problems (such as a corridor leak) because tenants cannot see whether an open ticket already exists.
4. No operational view for managers showing status counts, longest-waiting unresolved tickets, or average resolution turnaround.

Ad hoc phone and chat channels fail because they lack enforced state transitions, role-based access boundaries, and structured history. DwellOps enforces tenant/manager isolation on ticket and dashboard endpoints, non-skipping status transitions with atomic concurrency protection, privacy-preserving duplicate lookup across open tickets, and automated MongoDB aggregation of backlog counts, oldest unresolved age, and Open-to-Resolved turnaround metrics.

Source: `README.md`, `server/services/request.service.js`, `server/services/dashboard.service.js`.

## 3. System Context

```mermaid
flowchart LR
  Tenant["Tenant Browser"] --> Client["React SPA (Vite)"]
  Manager["Manager Browser"] --> Client
  Client -->|"HTTPS fonts"| Fonts["Google Fonts"]
  Client -->|"/api JSON + Bearer JWT"| API["Express REST API"]
  API -->|"Mongoose"| DB[("MongoDB")]
```

Tenants and managers access the React single-page application served by Vite (port `5173`), which proxies `/api` requests with Bearer JWT headers to the Express REST API (default port `5001`) backed by MongoDB. The only external network dependency referenced in code is Google Fonts (Fraunces, Space Grotesk, IBM Plex Mono) loaded in `client/index.html`.

Source: `client/index.html`, `client/vite.config.js`, `client/src/api/client.js`, `server/server.js`, `server/app.js`, `server/config/db.js`.

## 4. Layered Architecture and Responsibilities

```mermaid
flowchart TD
  Client["client/src/api/*"] --> Routes["server/routes/*"]
  Routes --> AuthMW["server/middleware/auth.js"]
  Routes --> RateMW["server/middleware/rateLimit.js"]
  Routes --> ValMW["server/middleware/validate.js"]
  Routes --> Controllers["server/controllers/*"]
  AuthMW --> Config["server/config/env.js"]
  AuthMW --> Services["server/services/*"]
  Controllers --> Services
  Services --> Models["server/models/*"]
  Models --> DB[("MongoDB")]
  Services --> ErrMW["server/middleware/AppError + errorHandler"]
```

### Layer Responsibilities
- **Frontend API and Hooks (`client/src/api/`, `client/src/hooks/`):** `apiRequest` attaches Bearer tokens from `localStorage` and normalizes API errors into `ApiError`. `useAuth` restores sessions via `/api/auth/me`, and `useDebounce` throttles duplicate-detection queries by 350ms.
- **Frontend Pages and Components (`client/src/pages/`, `client/src/components/`, `client/src/styles/theme.css`):** Six route screens (`LoginPage`, `RegisterPage`, `RequestsListPage`, `CreateRequestPage`, `RequestDetailPage`, `DashboardPage`), `ProtectedRoute` role guards, `Layout`, `ThemeToggle` (pre-paint script + view-transition reveal), and CSS-masked SVG `Icon` components.
- **Routes (`server/routes/`):** Define Express endpoints, attach `authenticate`, `requireRole`, `createRateLimiter`, and `express-validator` chains, and bind controllers. `GET /api/requests/similar` is registered before `GET /api/requests/:id` to prevent route shadowing.
- **Middleware (`server/middleware/`):** Cross-cutting JWT verification (`authenticate`), role enforcement (`requireRole`), auth rate limiting (`createRateLimiter`), validation error formatting (`validate`), domain error type (`AppError`), and central error/404 handlers (`errorHandler`, `notFoundHandler`). `authenticate` reads `getJwtSecret` from `server/config/env.js` and looks up active accounts via `findAuthUserById` in `server/services/auth.service.js`, keeping models encapsulated behind services.
- **Controllers (`server/controllers/`):** Thin HTTP adapters extracting params/query/body and `req.user`, calling services, returning status codes (`200`, `201`), and forwarding errors via `next(error)`.
- **Services (`server/services/`):** Enforce ownership, role field permissions, transition rules, atomic updates, duplicate search projections, and dashboard aggregations.
- **Models and Config (`server/models/`, `server/config/`):** Mongoose schemas, indexes, serialization transforms, environment getters (`env.js`), and DB lifecycle (`db.js`). `server/server.js` fails fast if `MONGODB_URI` is missing.

Source: `server/app.js`, `server/server.js`, `server/config/env.js`, `server/routes/`, `server/middleware/`, `server/controllers/`, `server/services/`, `server/models/`, `client/src/App.jsx`, `client/src/api/`.

## 5. Data Model and Indexing Rationale

```mermaid
erDiagram
  USER ||--o{ REQUEST : "createdBy"
  USER ||--o{ REQUEST : "assignedTo (nullable)"
  REQUEST ||--o{ COMMENT : "embeds comments[]"
  REQUEST ||--|{ STATUS_HISTORY : "embeds statusHistory[]"
  USER ||--o{ COMMENT : "author"
  USER ||--o{ STATUS_HISTORY : "changedBy"

  USER {
    ObjectId _id PK
    string name "2..80"
    string email UK "unique index"
    string passwordHash "select:false"
    string role "tenant | manager"
    date createdAt
    date updatedAt
  }

  REQUEST {
    ObjectId _id PK
    string title "5..100, text index"
    string description "10..1000, text index"
    string category "enum(5)"
    string priority "enum(4)"
    string status "enum(4), index"
    ObjectId createdBy FK "index"
    ObjectId assignedTo FK "nullable"
    date createdAt
    date updatedAt
  }

  COMMENT {
    ObjectId _id
    ObjectId author FK
    string text "1..1000"
    date createdAt
  }

  STATUS_HISTORY {
    string from "null | enum(4)"
    string to "enum(4)"
    ObjectId changedBy FK
    date at
  }
```

### Indexing Rationale
- `User.email` (`unique: true`): Enforces unique account emails at the database level and accelerates login/registration lookups.
- `Request.{ title: 'text', description: 'text' }`: Powers `GET /api/requests/similar?q=` via MongoDB `$text` search and `textScore` sorting without an external search engine.
- `Request.status`: Accelerates manager filter queries (`GET /api/requests?status=...`), `Open`-only similar-request filtering, and dashboard status grouping / unresolved backlog queries.
- `Request.createdBy`: Accelerates tenant-scoped list queries (`filter.createdBy = user.id`).
- Embedded `comments[]` and `statusHistory[]`: Avoids multi-collection `$lookup` joins on request detail reads and dashboard `statusHistory` aggregations.

Source: `server/models/User.js`, `server/models/Request.js`, `server/services/request.service.js`, `server/services/dashboard.service.js`.

## 6. Core Workflow Sequence and State Machine

### Atomic Status Transition Sequence (`PATCH /api/requests/:id/status`)

```mermaid
sequenceDiagram
  participant M as Manager Client
  participant A as auth.js (authenticate + requireRole)
  participant V as validate.js
  participant C as request.controller
  participant S as request.service
  participant DB as MongoDB (Request)

  M->>A: PATCH /api/requests/:id/status + Bearer JWT
  A->>S: findAuthUserById(payload.sub)
  S->>DB: User.findById(userId)
  DB-->>A: user (role: manager)
  A->>V: req.user attached
  V->>C: params.id + body.status valid
  C->>S: updateRequestStatus(id, nextStatus, req.user)
  S->>DB: findById(id).select("status")
  DB-->>S: currentStatus
  S->>DB: findOneAndUpdate({ _id, status: currentStatus }, $set + $push)
  DB-->>S: updated Request
  S->>DB: findById(id).populate(...)
  DB-->>S: populated Request
  S-->>C: request
  C-->>M: 200 OK { request }
```

### Request Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> Open: "tenant createRequest (request.service.js)"
  Open --> InProgress: "manager + atomic status=Open (request.service.js)"
  InProgress --> Resolved: "manager + atomic status=In Progress (request.service.js)"
  Resolved --> InProgress: "manager reopen + atomic status=Resolved (request.service.js)"
  Resolved --> Closed: "manager + atomic status=Resolved (request.service.js)"
  Closed --> [*]: "read-only terminal state (request.service.js)"
```

Every newly created request starts in `Open` with an initial `statusHistory` entry `{ from: null, to: 'Open', changedBy: user.id, at }`. `ALLOWED_TRANSITIONS` permits only forward steps (`Open -> In Progress -> Resolved -> Closed`) and a single backward reopen (`Resolved -> In Progress`). Once `Closed`, edits, status updates, and comments all fail with `409 REQUEST_CLOSED`.

Source: `server/routes/request.routes.js`, `server/controllers/request.controller.js`, `server/services/request.service.js`, `server/models/Request.js`.

## 7. Security Model

### Authentication
- Passwords are hashed with `bcryptjs` (`SALT_ROUNDS = 10`) on registration and verified with `bcrypt.compare` on login (`server/services/auth.service.js`). `passwordHash` has `select: false` and is stripped in `toJSON`, `toObject`, `sanitizeUser`, and populate field lists (`USER_PUBLIC_FIELDS = 'name email role'`).
- JWTs encode `{ sub: user._id, role: user.role }`, signed with `JWT_SECRET` from `server/config/env.js` and expiring per `JWT_EXPIRES_IN` (default `7d`). `authenticate` verifies signature/expiry and confirms the user still exists via `findAuthUserById`.
- The frontend stores JWTs in `localStorage` (`dwellops_token`) and sends `Authorization: Bearer <token>`.

### Authorization
- **Route guards:** `POST /api/requests` requires `tenant`; `PATCH /api/requests/:id/status` and `GET /api/dashboard` require `manager` (`403 FORBIDDEN` otherwise).
- **Ownership and field guards:** Tenants can list, view, edit, delete, and comment only on their own requests (`403` for another tenant's ticket). Tenants can edit/delete only while `Open` (`409`) and cannot modify `priority` or `assignedTo` (`403`). Managers can assign only to users with `role: 'manager'` or `null` (`400`).
- **Duplicate-lookup privacy:** `findSimilarRequests` returns only `{ _id, title, status }` of `Open` requests to tenants, preventing disclosure of descriptions or creators. Managers receive full populated documents.
- **HTTP hardening and rate limiting:** `helmet()`, CORS restricted to `CLIENT_ORIGIN`, `express.json({ limit: '100kb' })` in `server/app.js`, and an in-memory rate limiter (`20` requests per `15` minutes per IP, skipped in `NODE_ENV === 'test'`) on `POST /api/auth/login` and `POST /api/auth/register` (`server/middleware/rateLimit.js`).

### Input Validation
- `express-validator` chains validate MongoIds, string length bounds, email format, password length (`>= 8`), enums (`category`, `priority`, `status`, `role`), pagination integers (`page >= 1`, `limit 1..50`), and similar query `q` (`3..100` chars). `validate` converts errors into `400 VALIDATION_ERROR`.

### Known Security Weaknesses
- Storing JWTs in `localStorage` exposes tokens if an XSS vulnerability is introduced; there is no server-side token revocation list before expiry.
- In-memory rate limiting resets on server restart and does not share state across multiple API instances.
- `POST /api/auth/register` accepts `role: 'manager'` from public callers (suitable for demo/assessment, not production multi-tenant deployment).

Source: `server/app.js`, `server/config/env.js`, `server/middleware/auth.js`, `server/middleware/rateLimit.js`, `server/middleware/validate.js`, `server/services/auth.service.js`, `server/services/request.service.js`, `server/routes/auth.routes.js`, `server/routes/request.routes.js`, `client/src/api/client.js`, `client/src/components/ProtectedRoute.jsx`.

## 8. Error Handling Contract

All API errors pass through `errorHandler` (`server/middleware/errorHandler.js`) and return the uniform JSON envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "title", "message": "Title must be between 5 and 100 characters" }]
  }
}
```

| Condition | HTTP Status | Error Code | Origin |
|-----------|-------------|------------|--------|
| `express-validator` failure or Mongoose `ValidationError` | `400` | `VALIDATION_ERROR` | `validate.js`, `errorHandler.js` |
| Invalid ObjectId (`CastError`) or malformed JSON | `400` | `INVALID_ID` / `INVALID_JSON` | `errorHandler.js` |
| `status` sent on `PATCH /api/requests/:id` | `400` | `USE_STATUS_ENDPOINT` | `request.service.js` |
| Non-manager assignee on `PATCH /api/requests/:id` | `400` | `INVALID_ASSIGNEE` | `request.service.js` |
| Missing/deleted user token, invalid JWT, wrong credentials | `401` | `UNAUTHORIZED` / `INVALID_TOKEN` / `INVALID_CREDENTIALS` | `auth.js`, `auth.service.js` |
| Wrong role, non-owner access, tenant modifying priority/assignee | `403` | `FORBIDDEN` | `auth.js`, `request.service.js` |
| Unknown route, missing user, or missing request | `404` | `NOT_FOUND` / `USER_NOT_FOUND` / `REQUEST_NOT_FOUND` | `errorHandler.js`, `auth.service.js`, `request.service.js` |
| Duplicate email, disallowed transition, race loss, non-Open tenant edit/delete, Closed mutation | `409` | `EMAIL_EXISTS` / `INVALID_STATUS_TRANSITION` / `CONFLICT` / `REQUEST_NOT_OPEN` / `REQUEST_CLOSED` | `auth.service.js`, `request.service.js`, `errorHandler.js` |
| Too many auth attempts from one IP | `429` | `RATE_LIMITED` | `rateLimit.js` |
| Missing `JWT_SECRET` or unexpected server failure | `500` | `CONFIG_ERROR` / `INTERNAL_ERROR` | `auth.js`, `auth.service.js`, `errorHandler.js` |

Source: `server/middleware/AppError.js`, `server/middleware/errorHandler.js`, `server/middleware/rateLimit.js`, `server/middleware/validate.js`, `client/src/api/client.js`.

## 9. Concurrency and Consistency

```mermaid
flowchart TD
  Req["Incoming HTTP Request"] --> Auth["authenticate + requireRole"]
  Auth -->|"missing/bad JWT or wrong role"| E401["AppError 401 / 403"]
  Auth -->|"authorized"| Val["express-validator + validate.js"]
  Val -->|"invalid body/query/id"| E400["AppError 400 VALIDATION_ERROR"]
  Val -->|"valid"| Race["Concurrent PATCH /:id/status (Req A & Req B)"]
  Race --> Atomic["findOneAndUpdate(_id, status: currentStatus)"]
  Atomic -->|"first writer matches"| OK["200 OK + 1 history entry"]
  Atomic -->|"second writer gets null"| E409["AppError 409 CONFLICT"]
  E401 --> ErrMW["errorHandler.js JSON { error }"]
  E400 --> ErrMW
  E409 --> ErrMW
```

Status updates use optimistic single-document concurrency control: `updateRequestStatus` reads `currentStatus`, checks `ALLOWED_TRANSITIONS[currentStatus]`, and issues `Request.findOneAndUpdate({ _id: requestId, status: currentStatus }, { $set: { status: nextStatus }, $push: { statusHistory: ... } }, { new: true })`. Because MongoDB executes single-document `findOneAndUpdate` atomically, two simultaneous updates from `Open` to `In Progress` always produce one `200` with a single history append and one `409 CONFLICT`.

Non-status mutations (`updateRequest`, `addRequestComment`) use read-then-`save()`. Dashboard aggregation (`getDashboardStats`) computes `countsByStatus`, `oldestUnresolved`, and `averageResolutionTime` (restricted to `{ status: { $in: ['Resolved', 'Closed'] }, 'statusHistory.to': 'Resolved' }`) via `Promise.all` across three independent reads, so counts are point-in-time consistent per query rather than snapshot-isolated across all three.

Source: `server/services/request.service.js`, `server/services/dashboard.service.js`, `server/tests/workflow.test.js`.

## 10. Testing Strategy and Suite Proof Matrix

Backend tests run with Jest (`NODE_OPTIONS=--experimental-vm-modules jest`), Supertest against the exported Express `app` (`server/app.js`), and an isolated `mongodb-memory-server` instance managed by `server/tests/setupDb.js` (collections cleared after each test). Command: `cd server && npm test -- --coverage`.

| Suite File | Test Count | What It Proves |
|------------|------------|----------------|
| `server/tests/health.test.js` | 3 | `/api/health` returns 200; unknown route returns 404 standard error shape; malformed JSON returns 400 standard error shape |
| `server/tests/auth.test.js` | 11 | Tenant registration returns 201, expiring JWT (`exp > iat`), and omits `passwordHash`; duplicate email 409; invalid input 400 with details; login 200/401; `/me` 200/401; `requireRole('manager')` 403 for tenant and 200 for manager |
| `server/tests/requests.test.js` | 14 | Tenant create writes `Open` + initial `statusHistory`; invalid payload 400; manager create 403; tenant list isolation; manager filter + pagination; cross-tenant get/edit/delete 403; tenant priority edit 403; non-Open tenant edit/delete 409; manager priority update 200; Closed edit 409; manager hard delete 200 |
| `server/tests/workflow.test.js` | 6 | Full transition chain including reopen (`Resolved -> In Progress`) and recorded `statusHistory`; disallowed transitions return 409 without mutating DB; tenant status call 403; simultaneous `Promise.all` status race yields `[200, 409]` and 2 history entries; manager-only assignment (manager 200, tenant 400, unassign 200); comments 201/403/409 on Closed |
| `server/tests/similar.test.js` | 3 | Missing/short `q` returns 400; only `Open` requests match; tenant receives strictly `{ _id, title, status }` (no `description` or `createdBy`); manager receives full populated documents |
| `server/tests/dashboard.test.js` | 3 | Tenant calling `/api/dashboard` gets 403; manager receives accurate `countsByStatus`, 5 `oldestUnresolved` ordered by age (`ageHours`), and `averageResolutionHours: 4` matching `(2h + 6h) / 2` from seeded `statusHistory`; reopened tickets currently `In Progress` are excluded from `averageResolutionTime` |
| `server/tests/rateLimit.test.js` | 4 | Allows requests up to `maxRequests`, returns `429 RATE_LIMITED` when exceeded, resets after `windowMs`, and skips by default when `NODE_ENV === 'test'` |
| `server/tests/errorHandler.test.js` | 4 | Normalizes Mongoose `ValidationError` (`400 VALIDATION_ERROR`), `CastError` (`400 INVALID_ID`), MongoDB duplicate key `11000` (`409 CONFLICT`), and unexpected `Error` (`500 INTERNAL_ERROR` without stack/message leaks) |

Measured Jest coverage (8 suites, 48/48 tests passing):
- `server/services`: **91.89% statements, 81.25% branches, 100% functions, 93.00% lines** (`dashboard.service.js`: 100%, `request.service.js`: 91.08% stmts / 92.70% lines, `auth.service.js`: 90.62%).
- `server/middleware`: **89.47% statements, 72.13% branches, 100% functions, 90.27% lines** (`errorHandler.js`: 95.23% stmts / 94.73% lines, `rateLimit.js`: 83.33% stmts / 88.23% lines).
- All backend files: **91.66% statements, 74.01% branches, 98.30% functions, 92.57% lines**.

Frontend verification runs `cd client && npm run lint` and `cd client && npm run build`; there are no automated React component or E2E tests.

Source: `server/package.json`, `server/jest.config.js`, `server/tests/setupDb.js`, `server/tests/*.test.js`, `client/package.json`.

## 11. Design Decisions and Tradeoffs

| Decision | Alternatives Considered | Reason | Tradeoff |
|----------|-------------------------|--------|----------|
| Layered backend (`routes -> controllers -> services -> models`) in `server/` | Fat Express route handlers mixing HTTP, validation, and DB calls | Separates HTTP transport from business logic and keeps `server/app.js` testable without binding a fixed port | More files and boilerplate per endpoint |
| Atomic `findOneAndUpdate({ _id, status: currentStatus })` (`server/services/request.service.js`) | Read-modify-save (`doc.save()`) or multi-document transactions | Ensures concurrent updates yield one `200` and one `409` without duplicate history entries | Client must refresh/retry on `409`; atomicity is scoped to one document |
| Embedded `comments[]` and `statusHistory[]` in `Request` (`server/models/Request.js`) | Separate `Comment` and `StatusHistory` collections | Keeps detail reads and dashboard `statusHistory` aggregations on a single collection | Unbounded growth would approach MongoDB's 16 MB document limit |
| MongoDB `$text` index + role-based projection (`Request.js`, `request.service.js`) | Regex scans or external search engine (Elasticsearch / Atlas Search) | Avoids extra infrastructure while scrubbing tenant matches to `{ _id, title, status }` | Requires synced index (`Request.syncIndexes()`) and lacks fuzzy typo matching |
| JWT in `localStorage` + `Authorization: Bearer` (`client/src/api/client.js`) | `httpOnly` cookies or server-side sessions | Stateless auth across Vite proxy without CSRF token plumbing | Accessible to scripts if XSS occurs; no server-side revocation before expiry |
| `express-validator` chains normalized into `AppError` (`validate.js`, `errorHandler.js`) | Zod schemas or Mongoose-only validation | Rejects bad input before DB queries with uniform JSON error format | Length and enum rules are duplicated between route validators and Mongoose schemas |
| Plain CSS custom properties + CSS-masked SVG icons (`theme.css`, `Icon.jsx`) | Component libraries (MUI/Chakra/shadcn) and icon npm packages | Keeps frontend dependencies minimal and supports light/dark `data-theme` switching via `currentColor` | Styling and accessibility states must be maintained manually |
| Default API port `5001` (`server/config/env.js`, `client/vite.config.js`) | Default port `5000` | Avoids collision with macOS AirPlay Receiver on port `5000` (which returns `403`) | Must remain aligned between `server/.env` and `client/vite.config.js` |

Source: `server/services/request.service.js`, `server/models/Request.js`, `server/middleware/validate.js`, `server/config/env.js`, `client/src/api/client.js`, `client/src/styles/theme.css`.

## 12. Known Limitations and Future Work

### Deliberately Out of Scope
- Email, SMS, or push notifications; real-time WebSocket updates; file/photo uploads; password reset; SLA timers; multi-building tenancy; soft deletes; CSV/PDF exports.

### Current Code and Operational Gaps
- **Manager assignment UI:** `client/src/pages/RequestDetailPage.jsx` supports only "Assign to me" and "Unassign" because no API endpoint lists all managers for a picker; assigning another manager works via `PATCH /api/requests/:id` directly.
- **Auth production hardening:** Replace `localStorage` JWTs with `httpOnly` cookies or add a revocation store, move rate limiting to Redis for multi-instance deployments, and restrict manager self-registration in production.
- **Frontend testing:** Add automated React component and end-to-end tests beyond ESLint and Vite production builds.

Source: `README.md`, `server/middleware/rateLimit.js`, `server/routes/auth.routes.js`, `client/src/pages/RequestDetailPage.jsx`, `client/package.json`.

## 13. Requirement to Implementation to Test Traceability

| Requirement | Code Location | Test Coverage |
|-------------|---------------|---------------|
| User registration, login, `/me`, JWT expiry, omit `passwordHash` | `server/models/User.js`, `server/services/auth.service.js`, `server/routes/auth.routes.js` | `server/tests/auth.test.js` |
| Duplicate email returns `409`; wrong password/no token returns `401`; wrong role returns `403` | `server/services/auth.service.js`, `server/middleware/auth.js` | `server/tests/auth.test.js` |
| Valid request created as `Open` with initial `statusHistory: [{ from: null, to: 'Open' }]` | `server/models/Request.js`, `server/services/request.service.js` (`createRequest`) | `server/tests/requests.test.js` |
| Invalid payload returns `400` with field `details` in standard error shape | `server/middleware/validate.js`, `server/middleware/errorHandler.js` | `server/tests/health.test.js`, `server/tests/auth.test.js`, `server/tests/requests.test.js` |
| Tenant sees/edits/deletes only own requests, and only while `Open`; cross-tenant returns `403` | `server/services/request.service.js` (`listRequests`, `getRequestById`, `updateRequest`, `deleteRequest`) | `server/tests/requests.test.js` |
| Only managers change status, priority after creation, or assignment (to managers only) | `server/routes/request.routes.js`, `server/services/request.service.js` | `server/tests/requests.test.js`, `server/tests/workflow.test.js` |
| Status flow `Open -> In Progress -> Resolved -> Closed` + reopen `Resolved -> In Progress`; no skipping (`409`) | `server/services/request.service.js` (`ALLOWED_TRANSITIONS`, `updateRequestStatus`) | `server/tests/workflow.test.js` |
| Simultaneous status updates handled atomically: one `200`, one `409` | `server/services/request.service.js` (`findOneAndUpdate` on `{ _id, status: currentStatus }`) | `server/tests/workflow.test.js` |
| `Closed` requests are read-only, including comments (`409`) | `server/services/request.service.js` (`updateRequest`, `updateRequestStatus`, `addRequestComment`) | `server/tests/requests.test.js`, `server/tests/workflow.test.js` |
| Similar lookup (`GET /api/requests/similar?q=`) matches `Open` only; tenants see only `_id`, `title`, `status`; managers see full docs | `server/models/Request.js` (text index), `server/routes/request.routes.js`, `server/services/request.service.js` (`findSimilarRequests`) | `server/tests/similar.test.js` |
| Manager dashboard (`GET /api/dashboard`) returns status counts, 5 oldest unresolved with age, and hand-verified avg Open-to-Resolved time excluding reopened tickets; tenant gets `403` | `server/routes/dashboard.routes.js`, `server/services/dashboard.service.js` (`getDashboardStats`) | `server/tests/dashboard.test.js` |
| Frontend screens (login/register, filtered list, debounced similar create form, detail timeline/comments, manager dashboard) | `client/src/pages/*.jsx`, `client/src/components/ProtectedRoute.jsx`, `client/src/hooks/useDebounce.js` | Verified via `eslint`, `vite build`, and live browser screenshot captures (`docs/assets/`) |

Source: `server/models/`, `server/routes/`, `server/services/`, `server/middleware/`, `server/tests/`, `client/src/`, `docs/assets/`.
