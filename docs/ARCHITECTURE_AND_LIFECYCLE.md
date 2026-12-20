# FixFlow – Architecture and Request Lifecycle (≈ 2 pages)

## 1. Modules and dependency injection
`AppModule` imports **StorageModule, UsersModule, AuthModule, CategoriesModule, RequestsModule, ReportsModule** (+ `SeedModule`, `ConfigModule`).
Controllers only read HTTP input and call services; all rules live in services (`RequestsService`, `FeedbackService`, `CategoriesService`, `UsersService`, `ReportsService`) and in
`RequestAccessService`, the dedicated ownership component. Nothing is created with `new`: modules export what others import
(`StorageModule` exports `FIXFLOW_STORE`; `UsersModule` exports `UsersService`; `CategoriesModule` exports `CategoriesService`).
`AuthModule` registers two global guards through `APP_GUARD`; `AppModule` registers the global interceptor through `APP_INTERCEPTOR`.

## 2. Custom injection token and provider replacement
`FIXFLOW_STORE` (string token) is bound in `StorageModule` as `{ provide: FIXFLOW_STORE, useClass: InMemoryFixFlowStore }` and exported. The typed contract is the `FixFlowStore` interface.
Every service receives it by constructor injection: `constructor(@Inject(FIXFLOW_STORE) private readonly store: FixFlowStore)`.

**Replacement demo** (`test/provider-replacement.e2e-spec.ts`, `test/fake-fixflow.store.ts`): the test builds the *same* `AppModule` and calls
`.overrideProvider(FIXFLOW_STORE).useClass(FakeFixFlowStore)`. `FakeFixFlowStore` is a different implementation (arrays, operation log). The test asserts that `app.get(FIXFLOW_STORE)` is the fake,
that `CategoriesService` and `RequestsService` hold that very object, runs the full workflow over HTTP (create → assign → start → resolve → close → feedback, plus a duplicate-feedback 409) and checks the fake's log
(`insertCategory`, `insertRequest`, `insertFeedback`, `runExclusive`). No service file is edited. Run: `npm run test:swap`.

## 3. Request lifecycle (Nest order)
**middleware → guards → interceptor (entry) → pipes → controller → service → interceptor (return) → exception filter / response**

| Stage | Component (scope) | What it does |
|---|---|---|
| Middleware | `RequestIdMiddleware` (global, all routes) | creates the request ID, sets `req.requestId` and `X-Request-Id`, starts the timer, logs method/path/status/duration on the response `finish` event (so rejected requests are logged too; no tokens, passwords or Authorization header are logged) |
| Guard 1 | `JwtAuthGuard` (global) | verifies the Bearer token → 401 if missing/invalid/expired; loads the user; attaches `req.user` |
| Guard 2 | `RolesGuard` (global) | checks `@Roles()` → 403 |
| Interceptor | `ResponseWrapperInterceptor` (global) | entry; on return wraps `{ success: true, data, requestId }`; errors pass through unchanged; never wraps twice |
| Pipes | global `ValidationPipe` (transform, whitelist, forbidNonWhitelisted), `ParseIntPipe` on `:id`, `RequireAtLeastOneFieldPipe` on PATCH | DTO validation → 400 |
| Controller / Service | `RequestsController.create` → `RequestsService.createRequest` | HTTP only / business rules |

Guards run **before** pipes, so no guard relies on a transformed DTO (guards only read the token and route metadata; ownership checks happen in services after validation).

**Instrumented route: `POST /api/requests`** (`LIFECYCLE_TRACE=true`; numbered lines written with an `AsyncLocalStorage` request context, so no request data sits in singleton fields). Real captured output is in `docs/LIFECYCLE_EVIDENCE.md`.

* **Success (201):** #1 middleware → #2–3 JwtAuthGuard (token valid) → #4 RolesGuard → #5 interceptor entry → #6–7 ValidationPipe (valid) → #8 controller → #9 service → #10 interceptor return (wraps) → #11 response finished (log line `POST /api/requests 201`).
* **Authentication failure (401):** #1 middleware → #2–3 JwtAuthGuard throws. **Skipped:** RolesGuard, interceptor, pipes, controller, service. The middleware's `finish` handler still logs `401`, which is why failures that never reach the interceptor are captured.
* **Validation failure (400):** #1–#4 as above → #5 interceptor entry (interceptors run *before* pipes) → #6–7 ValidationPipe rejects → #8 interceptor sees the error and lets it pass (not wrapped) → #9 response finished. **Skipped:** controller and service.

## 4. Concurrency strategy
Node runs JavaScript on one thread, but `await` lets two requests interleave between "check" and "write". `InMemoryFixFlowStore.runExclusive(work)` is a promise-queue mutex: each operation starts only after the previous one finished (an error does not block the queue).
Every mutating service method (create, edit, cancel, assign, start, resolve, close, reopen, feedback, register, category create/update) runs **entirely** inside `runExclusive`, re-reads the record inside the block, performs **all checks first**, and only then writes the request and its history entry.
Therefore: (1) a competing request sees the committed result of the previous one, so the 5-request and 3-job limits cannot be bypassed and an already-changed status cannot be overwritten; (2) a rejected operation throws before any write, so the request, assignment and history stay unchanged.
Proof: the integration tests send parallel requests (4 assignments for 3 slots → 3×200 + 1×409; 4 creations with 2 free slots → 2×201 + 2×409; 5 identical registrations → 1×201 + 4×409) and check that the rejected ones left no history.
A database implementation of `FixFlowStore` would implement `runExclusive` with a transaction / row locks.
