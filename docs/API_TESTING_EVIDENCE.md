# API testing evidence – how to produce your screenshots

Previously generated outputs are in `docs/evidence/` (build, unit tests, integration tests, Newman, seed) and `docs/LIFECYCLE_EVIDENCE.md`. The saved Newman output is from the former full Postman collection.
**No screenshots are included**: none were taken, and none were invented. Take your own with the steps below, label each one with the scenario number from `ACCEPTANCE_CHECKLIST.md`, and add them to your submission.

## Postman smoke check
1. `npm install`, `cp .env.example .env`, set `JWT_SECRET`, then start the server: `npm run start:dev`.
2. Import `postman/FixFlow.postman_collection.json` and `postman/FixFlow.postman_environment.json`; select the environment.
3. Run the collection in order (right-click collection → *Run collection*). Each user folder logs in and fetches that user's profile. Screenshot the runner summary and the per-user profile results.

The Postman collection only checks login and profile access for the six seeded users. Use the Jest integration suite for the assignment scenarios below.
4. Scenario 10 (lifecycle logs): stop the server, set `LIFECYCLE_TRACE=true` in `.env`, start it again, send `POST /api/requests` (a) with a valid token, (b) without a token, (c) with `{"title":"x"}`, and screenshot the terminal. Compare with `docs/LIFECYCLE_EVIDENCE.md`.
5. Scenario 9 (seed reset): create some data, stop and start the server, and show `GET /api/requests` returning the 8 seeded requests again. `npm run seed` shows the seed summary.
6. Provider replacement: screenshot `npm run test:swap` output (PASS).
7. Screenshot `npm test` and `npm run test:e2e` summaries.

