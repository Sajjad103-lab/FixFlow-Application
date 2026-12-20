# Acceptance scenario checklist

Status legend: ✅ = covered by an automated check that was actually run (outputs in `docs/evidence/`). 📸 = you still need to capture a screenshot for your submission (see `API_TESTING_EVIDENCE.md`).
`test/fixflow.e2e-spec.ts` is the integration suite. The simplified Postman collection is a smoke check that logs in and fetches the profile for each of the six seeded users; the assignment scenarios below are covered by Jest.

| # | Assignment scenario | Jest (describe / test) | Status |
|---|---|---|---|
| 1 | Register and log in; reject duplicate email, incorrect password, role-escalation attempt | "register, login, duplicate email, wrong password, role escalation" | ✅ 📸 |
| 2 | Reject missing/invalid/expired tokens and cross-role operations; block another requester's record | "missing/invalid/expired tokens, cross-role operations, other users' records" | ✅ 📸 |
| 3 | OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED, feedback, dashboard counts | "OPEN -> ASSIGNED -> ... feedback, dashboards" | ✅ 📸 |
| 4 | Reject short descriptions, unknown body fields, malformed IDs, invalid enums, invalid pagination | "short descriptions, unknown fields, malformed IDs, invalid enums and pagination" | ✅ 📸 |
| 5 | Reject a sixth active request, a fourth concurrent technician job, an unsupported category assignment | "sixth active request, fourth technician job, unsupported category" | ✅ 📸 |
| 6 | Reject completion before starting, unassigned technician actions, edit/cancel after assignment | "invalid transitions, unassigned technician, edit/cancel after assignment" | ✅ 📸 |
| 7 | Reopen with a reason; assignment cleared; history retained; reject reopen over the owner's limit | "reopening RESOLVED work" | ✅ 📸 |
| 8 | Reject early/duplicate feedback; verify average rating and attribution after reopen + reassignment | "early/duplicate feedback and attribution after reopen and reassignment" | ✅ 📸 |
| 9 | Combine search, filters, pagination; verify scoping, totals, category deactivation, seeded data reset | "search, filters, pagination, scoping, categories, seed reset" | ✅ 📸 (reset: restart server, see README) |
| 10 | Request IDs, success wrapping, lifecycle logs for success/401/400, storage-provider replacement | "request IDs, success wrapping, error format"; `lifecycle.e2e-spec.ts`; `provider-replacement.e2e-spec.ts` | ✅ 📸 (`docs/LIFECYCLE_EVIDENCE.md` has real logs) |
| 11 | Competing assignment/creation requests near a capacity limit; limit holds; failed operations add no history | "competing requests near a capacity limit" | ✅ 📸 |

## Other checks
- Password hashes/secrets never returned: Jest "never exposes stack traces, password hashes or secrets".
- Public registration cannot create privileged accounts: scenario 1 + no privileged route exists.
- Seed: ≥2 requesters, 3 technicians, 1 dispatcher, 4 categories, 8 requests, technician category IDs: `docs/evidence/seed-output.txt`.
- Global `ValidationPipe` (`transform`, `whitelist`, `forbidNonWhitelisted`): `src/app.setup.ts`.
