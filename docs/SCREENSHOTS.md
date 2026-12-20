# DwellOps Screenshot Shot List

Manual capture guide because Playwright is not installed in this repository and source code modifications are restricted to `docs/` and `README.md`.

## Capture Prerequisites

1. Ensure MongoDB is running on `127.0.0.1:27017` and seed fresh demo data:
   ```bash
   cd server && npm run seed && npm run dev
   ```
2. Start the frontend in a second terminal:
   ```bash
   cd client && npm run dev
   ```
3. Create the target folder if it does not exist: `mkdir -p docs/assets`.
4. Use a desktop viewport (`1440x900`) at 100% zoom so tables, cards, and split grids render cleanly.

## Shot List

### 1. Login Screen
- **Target filename:** `docs/assets/01-login.png`
- **Route:** `http://localhost:5173/login`
- **User role:** Unauthenticated (logged out)
- **Data state:** Seeded database; `localStorage` cleared.
- **Must be visible:** DwellOps brand header, email and password inputs, Sign in button, link to `/register`, seeded demo credentials box, and theme toggle button in the top-right corner.

### 2. Register Screen
- **Target filename:** `docs/assets/02-register.png`
- **Route:** `http://localhost:5173/register`
- **User role:** Unauthenticated (logged out)
- **Data state:** Seeded database.
- **Must be visible:** Full Name, Email, Password, and Role (`tenant` / `manager`) selector, Create account button, link to `/login`, and theme toggle button.

### 3. Request List with Filters
- **Target filename:** `docs/assets/03-requests-list.png`
- **Route:** `http://localhost:5173/requests`
- **User role:** Manager (`priya@dwellops.dev` / `password123`)
- **Data state:** Seeded 7 requests; select `Open` in the Status filter (or `plumbing` in Category) so the Clear button and filtered request cards are both visible.
- **Must be visible:** Top navigation bar (`Requests`, `Dashboard`, manager role badge, theme toggle, Log out), filter bar with active filter and Clear button, request count, and filtered request cards showing status/priority badges and metadata.

### 4. Create Request Form with Validation Error
- **Target filename:** `docs/assets/04-create-validation-and-similar.png`
- **Route:** `http://localhost:5173/requests/new`
- **User role:** Tenant (`alice@dwellops.dev` / `password123`)
- **Data state:** Seeded database. Type `corridor leak` into Title (wait 400ms for the debounced `/api/requests/similar` lookup to return `"Water leak in corridor B near elevator"`), type `short` into Description (under 10 characters), and click **Submit Request**.
- **Must be visible:** Inline red validation error beneath Description (`Description must be between 10 and 1000 characters.`) alongside the populated **Similar Open Requests** warning panel showing the matching open ticket title and `Open` badge.

### 5. Request Detail with Timeline and Comments
- **Target filename:** `docs/assets/05-request-detail.png`
- **Route:** `http://localhost:5173/requests/<id>` (click `"Living room AC blowing warm air"` from the seeded list)
- **User role:** Manager (`priya@dwellops.dev` / `password123`)
- **Data state:** Seeded request in `In Progress` status with 2 `statusHistory` entries (`Created (Open)`, `Open -> In Progress`) and 1 seeded comment by Priya Nair.
- **Must be visible:** Request title, status/priority/category badges, description and metadata, Manager Controls panel (`Move to Resolved`, Priority dropdown, `Unassign`), Comments list with comment form, and chronological Status Timeline sidebar.

### 6. Manager Dashboard (Hero Image)
- **Target filename:** `docs/assets/06-manager-dashboard.png`
- **Route:** `http://localhost:5173/dashboard`
- **User role:** Manager (`priya@dwellops.dev` / `password123`)
- **Data state:** Seeded database (3 Open, 2 In Progress, 1 Resolved, 1 Closed; 2 resolved tickets with seeded `statusHistory`).
- **Must be visible:** All 4 status count cards (`Open: 3`, `In Progress: 2`, `Resolved: 1`, `Closed: 1`), highlighted **Avg Open -> Resolved** card showing hours and resolved count, and the **Oldest Unresolved Requests** table with 5 rows showing clickable titles, badges, assignees, and age in hours.
