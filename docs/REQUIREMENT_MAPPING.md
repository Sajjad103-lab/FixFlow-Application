# Requirement-to-file mapping (marking categories)

| Marks | Requirement | Implemented in |
|---|---|---|
| 15 | **Accounts & access** – registration (normalized unique email, bcrypt, no hash returned) | `src/auth/dto/register.dto.ts`, `src/auth/auth.service.ts`, `src/users/users.service.ts`, `src/common/decorators/transform.decorators.ts` |
| | Login + signed JWT with expiry, env secret, guard → 401 | `src/auth/auth.service.ts`, `src/auth/auth.module.ts` (JwtModule + `JWT_SECRET`/`JWT_EXPIRES_IN`), `src/auth/guards/jwt-auth.guard.ts`, `.env.example` |
| | Roles decorator + role guard; ownership in a dedicated component; seeded privileged accounts | `src/common/decorators/roles.decorator.ts`, `src/auth/guards/roles.guard.ts`, `src/requests/request-access.service.ts`, `src/seed/*` |
| 15 | **Catalog & discovery** – category CRUD/deactivate, unique name, seed of 4 | `src/categories/*`, `src/seed/seed-data.ts` |
| | Search + filters + role scoping before totals; pagination (1/10/max 50), newest first + ID tiebreak; details with assignment + history | `src/requests/requests.service.ts` (`listRequests`, `getRequestDetails`), `src/requests/dto/list-requests-query.dto.ts` |
| 25 | **Request & dispatch workflow** – create (≤5 active), edit/cancel while OPEN | `src/requests/requests.service.ts`, `dto/create-request.dto.ts`, `dto/update-request.dto.ts` |
| | Assignment (existing technician, category support, capacity 3) | `requests.service.ts` (`assignRequest`), `request-rules.ts` |
| | Start / resolve (20–1000) / close / reopen (10–500, clears assignment, limit check) | `requests.service.ts`, `dto/resolve-request.dto.ts`, `dto/reopen-request.dto.ts` |
| | Transition table, audit history, atomic checks | `request-rules.ts`, `requests.service.ts` (`applyStatusChange`), `src/storage/in-memory-fixflow.store.ts` (`runExclusive`) |
| 15 | **Dashboards & feedback** – role-specific dashboard from stored data | `src/reports/reports.service.ts`, `dashboard.controller.ts` |
| | Feedback (1–5, optional ≤500 comment, one per CLOSED request, owner only) | `src/requests/feedback.service.ts`, `dto/submit-feedback.dto.ts` |
| | Technician count + average (2 decimals, null), correct attribution | `reports.service.ts` (`calculateAverageRating`, `getTechnicianRatings`), `reports.controller.ts`, `feedback.service.ts` |
| 20 | **Architecture & validation** – six modules, controllers thin, constructor DI | `src/app.module.ts`, `src/*/\*.module.ts` |
| | `FIXFLOW_STORE` token, typed contract, in-memory provider exported; second fake implementation | `src/storage/fixflow-store.token.ts`, `fixflow-store.interface.ts`, `in-memory-fixflow.store.ts`, `storage.module.ts`, `test/fake-fixflow.store.ts`, `test/provider-replacement.e2e-spec.ts` |
| | DTOs, class-validator/transformer, global ValidationPipe, numeric conversion | `src/app.setup.ts`, all `dto/` folders, `transform.decorators.ts`, `src/common/pipes/*` |
| | `ParseIntPipe` on IDs; rules kept in services | `src/*/*.controller.ts`, services |
| 10 | **Lifecycle & cross-cutting** – request-ID middleware + logging | `src/common/middleware/request-id.middleware.ts` |
| | Response-wrapping interceptor | `src/common/interceptors/response-wrapper.interceptor.ts` |
| | Lifecycle evidence (instrumented `POST /api/requests`) | `src/common/context/*`, `src/common/pipes/traced-validation.pipe.ts`, `docs/ARCHITECTURE_AND_LIFECYCLE.md`, `docs/LIFECYCLE_EVIDENCE.md`, `test/lifecycle.e2e-spec.ts` |
| – | **Submission items** – README, `.env.example`, lockfile, tsconfig/Nest config, seed command, Postman collection + environment, tests, evidence | `README.md`, `.env.example`, `package-lock.json`, `tsconfig*.json`, `nest-cli.json`, `src/seed/run-seed.ts`, `postman/*`, `test/*`, `src/**/*.spec.ts`, `docs/*` |
