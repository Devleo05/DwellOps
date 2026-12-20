# DwellOps

Maintenance request tracker for small residential buildings. Tenants submit and
track repair requests; managers triage, assign, update status, and monitor
turnaround times.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React (Vite) |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Auth | JWT, bcryptjs |
| Testing | Jest, Supertest, mongodb-memory-server |

## Project Structure

```text
DwellOps/
├── server/
│   ├── config/       # Environment and MongoDB connection
│   ├── models/       # Mongoose schemas
│   ├── routes/       # Express route definitions
│   ├── controllers/  # HTTP request handlers
│   ├── services/     # Business logic and DB queries
│   ├── middleware/   # Auth, validation, error handling
│   ├── tests/        # Jest + Supertest suites
│   ├── app.js        # Express app setup
│   └── server.js     # Entry point
├── client/
│   └── src/
│       ├── api/        # Backend API client
│       ├── components/ # Reusable UI components
│       ├── pages/      # Route views
│       └── hooks/      # Custom React hooks
└── docs/             # Supporting docs and screenshots
```

## Setup & Run

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)

### 1. Server
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

### 2. Client
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

### 3. Test & Lint
```bash
cd server && npm test && npm run lint
cd client && npm run lint
```

## API Endpoints

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| GET | `/api/health` | Public | API health check |
| POST | `/api/auth/register` | Public | Register tenant or manager account |
| POST | `/api/auth/login` | Public | Authenticate and receive JWT |
| GET | `/api/auth/me` | Authenticated | Get current authenticated user |
| GET | `/api/requests` | Authenticated | List requests (filters + pagination) |
| POST | `/api/requests` | Tenant | Create a new maintenance request |
| GET | `/api/requests/similar?q=` | Authenticated | Find similar Open requests (text index) |
| GET | `/api/requests/:id` | Owner / Manager | Fetch a single request |
| PATCH | `/api/requests/:id` | Owner (Open) / Manager | Update details, priority, or assignment |
| PATCH | `/api/requests/:id/status` | Manager | Atomic status transition + history |
| POST | `/api/requests/:id/comments` | Owner / Manager | Add comment (blocked when Closed) |
| DELETE | `/api/requests/:id` | Owner (Open) / Manager | Hard-delete a request |
| GET | `/api/dashboard` | Manager | Status counts, 5 oldest unresolved, avg resolution time |

## Status Workflow
`Open -> In Progress -> Resolved -> Closed` (reopen allowed via `Resolved -> In Progress`). Transitions use atomic `findOneAndUpdate` on the expected current status (`409` on race); `Closed` requests are read-only.
