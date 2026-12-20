# FixFlow – Campus Maintenance and Service Dispatch System

**Student name:** `SajjadEjaz`  **Roll number:** `241932`
**Course:** Full Stack Web Development (CS-301), Fall 2026, Air University Islamabad – Assignment 2

FixFlow uses a React client and a NestJS + TypeScript REST API. Campus members submit maintenance requests, a dispatcher assigns suitable
technicians, technicians record progress, and the requester confirms the work and gives feedback. The API enforces roles,
ownership and valid status transitions, and keeps an audit history of every status change. Storage uses the injected
`FIXFLOW_STORE` provider: in-memory by default, or PostgreSQL when `DATABASE_URL` is configured.

> **AI acknowledgement:** this project was generated with the assistance of an AI model (Claude, Anthropic) and then
> verified by running the build, the tests and the Postman smoke collection (outputs in `docs/evidence/`). I must be able to explain and modify every feature in the demonstration.

## Tested versions

| Tool | Version |
|---|---|
| Node.js | v22.23.5 (package `engines`: >= 18.18) |
| npm | 10.9.9 |
| NestJS (`@nestjs/common`, `@nestjs/core`) | 10.4.22 |
| `@nestjs/jwt` / `@nestjs/config` | 10.2.0 / 3.3.0 |
| class-validator / class-transformer | 0.14.4 / 0.5.1 |
| bcryptjs (pure JavaScript, no native build) | 2.4.3 |
| TypeScript / Jest | 5.9.3 / 29.7.0 |

## Installation and first run

```bash
npm install
# Only when .env is missing, copy .env.example to .env
# open .env and set JWT_SECRET to a long random value
npm run build
npm run start:dev           # or: npm run start  /  npm run start:prod (after build)
```

The API listens on `http://localhost:3000/api` (change `PORT` in `.env`).

### React application

From the FixFlow directory, run `npm install` once and `npm start`. Open [FixFlow](http://localhost:3000/). NestJS serves the compiled client and the API on the same port. Keep an existing .env file. Registration creates requesters. Use the demo accounts below for dispatcher and technician access on seeded installations.

React Router uses hash URLs so bookmarks survive a page refresh. React Context provides the signed-in profile. The browser keeps the access token in session storage for the current tab. The client reloads server data after changes. The API enforces role and ownership checks.

For hot reload, run `npm run start:dev` and `npm run start:web` in separate terminals. Open the Vite URL. Its proxy targets port 3000 by default. Adjust frontend/vite.config.mjs if you change the API port.

Run `npm run build` followed by `npm run test:web` to exercise registration, request creation, assignment, repair, closure and feedback in headless Microsoft Edge. Set BROWSER_CHANNEL to chrome to use Chrome instead. The browser test starts a separate seeded in-memory server. Jest also uses in-memory storage.

### Environment variables (`.env`)

| Variable | Meaning | Default in `.env.example` |
|---|---|---|
| `PORT` | HTTP port | 3000 |
| `JWT_SECRET` | secret that signs tokens (**required**, the server refuses to start without it) | placeholder |
| `JWT_EXPIRES_IN` | token lifetime (`15m`, `1h`, `2d`) | 1h |
| `BCRYPT_ROUNDS` | bcrypt cost factor | 10 |
| `SEED_ON_STARTUP` | load demo data when the server starts | true |
| `LIFECYCLE_TRACE` | print numbered lifecycle lines for `POST /api/requests` | false |
| `DATABASE_URL` | PostgreSQL connection string; enables persistent storage and migrations | empty (in-memory) |

### PostgreSQL database and migrations

Set `DATABASE_URL` in `.env` to a PostgreSQL connection string, for example
`postgres://fixflow:password@localhost:5432/fixflow`. Run `npm run db:migrate` to apply pending SQL migrations.
The application also applies pending migrations at startup. The schema covers users and technician/category
capabilities, service requests, status history, and feedback. Applied migration filenames are recorded in
`schema_migrations`.

With PostgreSQL configured, `SEED_ON_STARTUP=true` loads demo data only when the database is empty; it will not
overwrite existing records. `npm run seed` explicitly resets and reloads the configured database. Without
`DATABASE_URL`, the existing in-memory storage and reset-on-startup seed behavior are unchanged.

## Seed command and storage-reset behaviour

```bash
npm run seed
```

The seed is **reproducible**: it clears the configured store, restarts all ID counters at 1 and loads 6 users, 4 categories,
8 requests (with audit history) and 1 feedback record, with fixed timestamps.

With in-memory storage, data exists only while a process runs:

* `npm run seed` is a separate process: it proves the seed works and prints the demo accounts, then its data disappears.
* The **running server seeds itself on every start** (`SEED_ON_STARTUP=true`). So **restarting the server resets everything to the seed data** – this is the reset mechanism used for the demonstration and for the Postman collection.
* Nothing is written to disk. Set `SEED_ON_STARTUP=false` to start with an empty store (no accounts could then log in, because privileged accounts exist only through the seed).
* PostgreSQL data persists across restarts, and startup seeding only runs when the database is empty.

### Demo accounts (demonstration values only)

| Role | Email | Password | ID | Supports categories |
|---|---|---|---|---|
| REQUESTER | `ali.requester@fixflow.test` | `Requester123` | 1 | – |
| REQUESTER | `sara.requester@fixflow.test` | `Requester123` | 2 | – |
| TECHNICIAN | `usman.tech@fixflow.test` | `Technician123` | 3 | Electrical (1), Plumbing (2) |
| TECHNICIAN | `bilal.tech@fixflow.test` | `Technician123` | 4 | Plumbing (2), Furniture (4) |
| TECHNICIAN | `zainab.tech@fixflow.test` | `Technician123` | 5 | IT Support (3), Electrical (1) |
| DISPATCHER | `dispatcher@fixflow.test` | `Dispatcher123` | 6 | – |

Categories: 1 Electrical, 2 Plumbing, 3 IT Support, 4 Furniture.
Seeded requests: 1 OPEN (IT, Ali) · 2 ASSIGNED to Usman (Plumbing, Ali) · 3 OPEN (Furniture, Ali) · 4 RESOLVED by Bilal (Plumbing, Ali) ·
5 IN_PROGRESS with Usman (Electrical, Sara) · 6 OPEN (IT, Sara) · 7 CLOSED with a 4-star rating for Usman (Electrical, Sara) · 8 CANCELLED (Furniture, Sara).

## Running tests

```bash
npm test             # 34 unit tests (store, rules, DTOs, middleware, interceptor, pipe, rating maths)
npm run test:e2e     # 65 integration tests over HTTP (all acceptance scenarios, concurrency, lifecycle order, provider replacement)
npm run test:swap    # only the provider-replacement demonstration
```

Tests need no `.env` file (`test/setup-env.ts` sets the variables). Latest real outputs are in `docs/evidence/`.

### Postman / Newman

Import `postman/FixFlow.postman_collection.json` and `postman/FixFlow.postman_environment.json`.
Run each user's folder in order: it logs in the seeded account and then fetches that user's profile. The collection covers all six seeded users and does not need a fresh seed or a `jwtSecret` override. Or with Newman:

```bash
npm install -g newman
newman run postman/FixFlow.postman_collection.json -e postman/FixFlow.postman_environment.json
```

## API endpoints

All routes start with `/api`. Success responses are `{ "success": true, "data": ..., "requestId": "..." }`; errors are the standard NestJS error body. Every response has an `X-Request-Id` header. Send `Authorization: Bearer <accessToken>` on protected routes.

| Method & path | Who | Success |
|---|---|---|
| `POST /auth/register` | public (always creates a REQUESTER) | 201 |
| `POST /auth/login` | public | 200 |
| `GET /users/me` | any authenticated user | 200 |
| `GET /categories` | any authenticated user (active only) | 200 |
| `POST /categories` | DISPATCHER | 201 |
| `PATCH /categories/:id` (update / deactivate with `active:false`) | DISPATCHER | 200 |
| `POST /requests` | REQUESTER | 201 |
| `GET /requests?search&categoryId&status&priority&page&limit` | scoped (requester own, technician assigned, dispatcher all) | 200 |
| `GET /requests/:id` (request + assignment + history + feedback) | scoped | 200 |
| `PATCH /requests/:id` (edit while OPEN) | owner | 200 |
| `POST /requests/:id/cancel` | owner, OPEN → CANCELLED | 200 |
| `POST /requests/:id/assign` `{technicianId}` | DISPATCHER, OPEN → ASSIGNED | 200 |
| `POST /requests/:id/start` | assigned TECHNICIAN, ASSIGNED → IN_PROGRESS | 200 |
| `POST /requests/:id/resolve` `{resolutionNote}` | assigned TECHNICIAN, IN_PROGRESS → RESOLVED | 200 |
| `POST /requests/:id/close` | owner, RESOLVED → CLOSED | 200 |
| `POST /requests/:id/reopen` `{reason}` | owner, RESOLVED → OPEN (clears assignment) | 200 |
| `POST /requests/:id/feedback` `{rating, comment?}` | owner of a CLOSED request | 201 |
| `GET /dashboard` | role-specific summary | 200 |
| `GET /reports/technicians` (feedback count + average rating) | DISPATCHER | 200 |

`GET /users/me` and `GET /reports/technicians` are small documented additions that support the assessed requirements.

### Sample bodies

```jsonc
// POST /api/auth/register
{ "fullName": "New Student", "email": "new.student@example.com", "password": "Passw0rdOK" }
// POST /api/auth/login
{ "email": "ali.requester@fixflow.test", "password": "Requester123" }
// POST /api/categories  (dispatcher)
{ "name": "Gardening", "description": "Lawns, hedges and campus gardens.", "active": true }
// PATCH /api/categories/5   – deactivate
{ "active": false }
// POST /api/requests  (requester)
{ "title": "Projector will not start", "description": "The ceiling projector shows no power light at all.",
  "categoryId": 3, "building": "Academic Block A", "room": "204", "priority": "HIGH" }
// POST /api/requests/1/assign  (dispatcher)
{ "technicianId": 5 }
// POST /api/requests/1/resolve  (technician) – 20 to 1000 characters
{ "resolutionNote": "Replaced the power supply board and tested the projector." }
// POST /api/requests/1/reopen  (owner) – 10 to 500 characters
{ "reason": "The fault came back the next day." }
// POST /api/requests/1/feedback  (owner)
{ "rating": 5, "comment": "Quick and tidy work." }
```

### Validation rules (summary)
Full name 3–80 · email valid and unique after trim+lower-case · password 8–72 with a letter and a digit (never trimmed) ·
category name 3–50, description 10–300, `active` a real boolean · title 5–100, description 20–1000, building 2–80, room 1–30 (trimmed, whitespace-only rejected) ·
resolution note 20–1000 · reopen reason 10–500 · rating integer 1–5, comment ≤ 500 · `page` ≥ 1, `limit` 1–50 (defaults 1 and 10) · IDs positive integers.
Unknown body/query fields are rejected (400). Empty PATCH bodies are rejected (400).

### HTTP status codes
201 created · 200 reads/actions · 400 invalid input (also: unknown/inactive category, unknown or non-technician `technicianId`) · 401 missing/invalid/expired token or wrong login · 403 wrong role **or** not your record (existing record, unauthorized) · 404 missing record · 409 duplicate email/category/feedback, capacity or active-limit violations, **unsupported technician category**, invalid status transition.
Order of checks: token (401) → role (403) → body validation (400) → record exists (404) → ownership (403) → state/limits (409).

### Interpretation notes
* **Active-request limit on reopen:** a RESOLVED request is still "active". The reopen is rejected (409) when the owner already has five active requests, counting the resolved one. To reopen, close or cancel another request first.
* A technician sees a request only while it is assigned to them; after a reopen the assignment is cleared, so the old technician loses access, but the history keeps the events.
* Feedback is attributed to the technician who completed the final successful repair (stored when a request is resolved, cleared on reopen).
* Average ratings are numbers rounded to two decimals (`4.5` is `4.50`); a technician without feedback has `null`.

## Project structure

```
src/
  main.ts, app.module.ts, app.setup.ts     bootstrap, module wiring, prefix + global ValidationPipe
  common/   decorators (Roles, Public, CurrentUser, Trim...), enums, interceptor, middleware, pipes, request context
  storage/  FIXFLOW_STORE token, FixFlowStore interface, InMemoryFixFlowStore, StorageModule, entities
  auth/     AuthModule, controller, service, DTOs, JwtAuthGuard, RolesGuard
  users/    UsersModule (registration, password hashing, /users/me)
  categories/ requests/ reports/           feature modules (controller, service, DTOs)
  seed/     seed data, SeedService, `npm run seed`
test/       integration tests, fake storage (provider replacement), Jest config
postman/    collection + environment      docs/  architecture, lifecycle, checklists, evidence
```

## Documentation and evidence
* `docs/ARCHITECTURE_AND_LIFECYCLE.md` – architecture, lifecycle, concurrency, provider replacement (≤ 2 pages)
* `docs/LIFECYCLE_EVIDENCE.md` – real captured logs for success / 401 / 400
* `docs/ACCEPTANCE_CHECKLIST.md`, `docs/REQUIREMENT_MAPPING.md`, `docs/API_TESTING_EVIDENCE.md`
* `docs/evidence/` – real build, test and Newman output (the Newman output is from the former full Postman collection)

## Known limitations
* In-memory storage: all data is lost when the process stops; use PostgreSQL via `DATABASE_URL` for persistence.
* Lists filter and sort in memory (fine for this demo size).
* bcrypt only uses the first 72 **bytes** of a password; the 72-**character** limit can allow a password with multi-byte characters to exceed that.
* No refresh tokens or logout revocation (optional in the assignment); tokens stay valid until they expire.
* Expired-token behaviour is verified by Jest.
* No rate limiting, HTTPS or CORS configuration.
