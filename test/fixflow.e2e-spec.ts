import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as request from 'supertest';
import { SeedService } from '../src/seed/seed.service';
import { ACCOUNTS, ApiClient, CATEGORY, createTestApp, silenceHttpLogs, validRequestBody } from './test-helpers';

/**
 * Integration tests: the real application is started in-process and called over HTTP (supertest).
 * Every test gets a freshly seeded application. The describe names follow the assignment's acceptance scenarios.
 */
describe('FixFlow API (integration)', () => {
  let app: INestApplication;
  let api: ApiClient;
  let ali: string, sara: string, usman: string, bilal: string, zainab: string, dina: string;

  beforeEach(async () => {
    silenceHttpLogs();
    app = await createTestApp();
    api = new ApiClient(app);
    [ali, sara, usman, bilal, zainab, dina] = await Promise.all([
      api.login(ACCOUNTS.ali), api.login(ACCOUNTS.sara), api.login(ACCOUNTS.usman),
      api.login(ACCOUNTS.bilal), api.login(ACCOUNTS.zainab), api.login(ACCOUNTS.dina),
    ]);
  });

  afterEach(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  const createRequest = async (token: string, overrides: Record<string, unknown> = {}) =>
    (await api.post('/api/requests', token, validRequestBody(overrides)).expect(201)).body.data;
  const assign = (token: string, requestId: number, technicianId: number) =>
    api.post(`/api/requests/${requestId}/assign`, token, { technicianId });
  const historyOf = async (token: string, requestId: number) =>
    (await api.get(`/api/requests/${requestId}`, token).expect(200)).body.data.history as Array<Record<string, any>>;
  const longNote = 'The fault was found and repaired, then tested for ten minutes.';

  // ------------------------------------------------------------------ 1. accounts
  describe('Scenario: register, login, duplicate email, wrong password, role escalation', () => {
    const newUser = { fullName: 'New Student', email: '  New.Student@Example.com ', password: 'Passw0rdOK' };

    it('registers a REQUESTER, normalizes the email, wraps the response and never returns secrets', async () => {
      const response = await api.post('/api/auth/register', undefined, newUser).expect(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({ fullName: 'New Student', email: 'new.student@example.com', role: 'REQUESTER' });
      expect(JSON.stringify(response.body)).not.toMatch(/password|hash/i);
      expect(response.headers['x-request-id']).toBe(response.body.requestId);
    });

    it('rejects a duplicate email even when written with different case or spaces (409)', async () => {
      await api.post('/api/auth/register', undefined, newUser).expect(201);
      await api.post('/api/auth/register', undefined, { ...newUser, email: 'NEW.STUDENT@example.com' }).expect(409);
    });

    it('rejects role escalation and any other unknown field (400)', async () => {
      for (const extra of [{ role: 'DISPATCHER' }, { userId: 99 }, { isAdmin: true }]) {
        const response = await api.post('/api/auth/register', undefined, { ...newUser, ...extra }).expect(400);
        expect(JSON.stringify(response.body.message)).toMatch(/should not exist/);
      }
      await api.post('/api/auth/login', undefined, { email: 'new.student@example.com', password: 'Passw0rdOK' }).expect(401);
    });

    it('validates name, email and password rules (400)', async () => {
      const bad = [
        { ...newUser, fullName: 'ab' }, { ...newUser, email: 'not-an-email' }, { ...newUser, password: 'short1' },
        { ...newUser, password: 'onlyletters' }, { ...newUser, password: '1234567890' }, { ...newUser, password: 'a1'.repeat(37) },
      ];
      for (const body of bad) {
        await api.post('/api/auth/register', undefined, body).expect(400);
      }
    });

    it('logs in a registered user and returns a signed token; wrong password and unknown email give the same 401', async () => {
      await api.post('/api/auth/register', undefined, newUser).expect(201);
      const ok = await api.post('/api/auth/login', undefined, { email: 'NEW.student@example.com', password: 'Passw0rdOK' }).expect(200);
      expect(ok.body.data.accessToken.split('.')).toHaveLength(3);
      expect(ok.body.data.user.role).toBe('REQUESTER');

      const wrongPassword = await api.post('/api/auth/login', undefined, { email: 'new.student@example.com', password: 'WrongPass1' }).expect(401);
      const unknownEmail = await api.post('/api/auth/login', undefined, { email: 'nobody@example.com', password: 'WrongPass1' }).expect(401);
      expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
    });

    it('GET /api/users/me returns the profile without password data', async () => {
      const response = await api.get('/api/users/me', usman).expect(200);
      expect(response.body.data).toMatchObject({ id: ACCOUNTS.usman.id, role: 'TECHNICIAN', supportedCategoryIds: [1, 2] });
      expect(JSON.stringify(response.body)).not.toMatch(/password|hash/i);
    });
  });

  // ------------------------------------------------------------------ 2. tokens and authorization
  describe('Scenario: missing/invalid/expired tokens, cross-role operations, other users\' records', () => {
    it('returns 401 for a missing, malformed, invalid or expired token', async () => {
      await api.get('/api/requests').expect(401);
      await request(api.server).get('/api/requests').set('Authorization', 'Token abc').expect(401);
      await request(api.server).get('/api/requests').set('Authorization', 'Bearer not.a.jwt').expect(401);

      const expiredToken = await app.get(JwtService).signAsync({ sub: ACCOUNTS.ali.id, role: 'REQUESTER' }, { expiresIn: '-10s' });
      const response = await api.get('/api/requests', expiredToken).expect(401);
      expect(response.body.message).toMatch(/expired/i);

      const wrongSecret = await new JwtService({ secret: 'some-other-secret' }).signAsync({ sub: 1, role: 'DISPATCHER' });
      await api.get('/api/requests', wrongSecret).expect(401);
    });

    it('ignores a role claim inside a token: the role always comes from the stored account', async () => {
      const forged = await app.get(JwtService).signAsync({ sub: ACCOUNTS.ali.id, role: 'DISPATCHER' });
      await api.get('/api/reports/technicians', forged).expect(403);
    });

    it('returns 403 when the role is wrong', async () => {
      await assign(ali, 1, ACCOUNTS.usman.id).expect(403);
      await api.post('/api/requests', usman, validRequestBody()).expect(403);
      await api.post('/api/requests', dina, validRequestBody()).expect(403);
      await api.post('/api/categories', ali, { name: 'Gardening', description: 'Garden and lawn maintenance work.' }).expect(403);
      await api.post('/api/requests/2/start', dina).expect(403);
      await api.post('/api/requests/4/close', usman).expect(403);
      await api.get('/api/reports/technicians', usman).expect(403);
    });

    it('returns 403 (not 404) when a requester or technician touches a record that is not theirs', async () => {
      await api.get('/api/requests/5', ali).expect(403); // Sara's request
      await api.patch('/api/requests/5', ali, { title: 'Hijacked title' }).expect(403);
      await api.post('/api/requests/5/cancel', ali).expect(403);
      await api.get('/api/requests/1', usman).expect(403); // OPEN and unassigned
      await api.get('/api/requests/1', sara).expect(403);
      await api.get('/api/requests/4', sara).expect(403);
      await api.post('/api/requests/4/close', sara).expect(403); // Ali's RESOLVED request
      await api.post('/api/requests/4/reopen', sara, { reason: 'Not mine to reopen at all' }).expect(403);
      await api.get('/api/requests/999', dina).expect(404);
    });
  });

  // ------------------------------------------------------------------ 3. full workflow
  describe('Scenario: OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED, feedback, dashboards', () => {
    it('completes the workflow with a complete, chronological audit history and correct ratings', async () => {
      const created = await createRequest(ali);
      expect(created).toMatchObject({ status: 'OPEN', requesterId: ACCOUNTS.ali.id, assignedTechnicianId: null });
      const id = created.id;

      const assigned = await assign(dina, id, ACCOUNTS.usman.id).expect(200);
      expect(assigned.body.data).toMatchObject({ status: 'ASSIGNED', assignedTechnicianId: ACCOUNTS.usman.id });
      await api.post(`/api/requests/${id}/start`, usman).expect(200);
      await api.post(`/api/requests/${id}/resolve`, usman, { resolutionNote: longNote }).expect(200);
      await api.post(`/api/requests/${id}/close`, ali).expect(200);
      const feedback = await api.post(`/api/requests/${id}/feedback`, ali, { rating: 5, comment: 'Quick and tidy work.' }).expect(201);
      expect(feedback.body.data).toMatchObject({ rating: 5, technicianId: ACCOUNTS.usman.id });

      const details = (await api.get(`/api/requests/${id}`, ali).expect(200)).body.data;
      expect(details.assignment).toEqual({ technicianId: ACCOUNTS.usman.id, technicianName: 'Usman Tariq' });
      expect(details.feedback.rating).toBe(5);
      expect(details.history.map((e: any) => [e.oldStatus, e.newStatus, e.actorId])).toEqual([
        [null, 'OPEN', ACCOUNTS.ali.id],
        ['OPEN', 'ASSIGNED', ACCOUNTS.dina.id],
        ['ASSIGNED', 'IN_PROGRESS', ACCOUNTS.usman.id],
        ['IN_PROGRESS', 'RESOLVED', ACCOUNTS.usman.id],
        ['RESOLVED', 'CLOSED', ACCOUNTS.ali.id],
      ]);
      expect(details.history[3].note).toBe(longNote);
      expect(details.history.every((e: any) => typeof e.createdAt === 'string')).toBe(true);
      // the technician can see the history of work assigned to them
      expect((await historyOf(usman, id))).toHaveLength(5);

      // Usman had one seeded rating (4); now 5 -> count 2, average 4.5. Zainab has no feedback -> null.
      const report = (await api.get('/api/reports/technicians', dina).expect(200)).body.data;
      expect(report.find((t: any) => t.technicianId === ACCOUNTS.usman.id)).toMatchObject({ feedbackCount: 2, averageRating: 4.5 });
      expect(report.find((t: any) => t.technicianId === ACCOUNTS.zainab.id)).toMatchObject({ feedbackCount: 0, averageRating: null });
    });

    it('derives role-specific dashboards from the stored data', async () => {
      const requesterBoard = (await api.get('/api/dashboard', ali).expect(200)).body.data;
      expect(requesterBoard).toMatchObject({ role: 'REQUESTER', totalRequests: 4,
        countsByStatus: { OPEN: 2, ASSIGNED: 1, IN_PROGRESS: 0, RESOLVED: 1, CLOSED: 0, CANCELLED: 0 } });

      const technicianBoard = (await api.get('/api/dashboard', usman).expect(200)).body.data;
      expect(technicianBoard).toMatchObject({ role: 'TECHNICIAN', totalAssignedRequests: 3,
        countsByStatus: { ASSIGNED: 1, IN_PROGRESS: 1, CLOSED: 1, OPEN: 0 },
        currentWorkload: { activeJobs: 2, capacity: 3, availableSlots: 1 } });

      const dispatcherBoard = (await api.get('/api/dashboard', dina).expect(200)).body.data;
      expect(dispatcherBoard.countsByStatus).toEqual({ OPEN: 3, ASSIGNED: 1, IN_PROGRESS: 1, RESOLVED: 1, CLOSED: 1, CANCELLED: 1 });
      expect(dispatcherBoard.countsByCategory).toEqual([
        { categoryId: 1, categoryName: 'Electrical', active: true, count: 2 },
        { categoryId: 2, categoryName: 'Plumbing', active: true, count: 2 },
        { categoryId: 3, categoryName: 'IT Support', active: true, count: 2 },
        { categoryId: 4, categoryName: 'Furniture', active: true, count: 2 },
      ]);
      expect(dispatcherBoard.technicianWorkload.find((t: any) => t.technicianId === ACCOUNTS.usman.id))
        .toMatchObject({ assignedCount: 1, inProgressCount: 1, activeJobs: 2, availableSlots: 1 });

      // dashboard counts follow later changes
      await api.post('/api/requests/1/cancel', ali).expect(200);
      const after = (await api.get('/api/dashboard', ali).expect(200)).body.data;
      expect(after.countsByStatus).toMatchObject({ OPEN: 1, CANCELLED: 1 });
    });
  });

  // ------------------------------------------------------------------ 4. validation
  describe('Scenario: short descriptions, unknown fields, malformed IDs, invalid enums and pagination', () => {
    it('rejects invalid request bodies with 400', async () => {
      const bad: Array<Record<string, unknown>> = [
        { description: 'too short' }, { title: 'abc' }, { title: '     ' }, { building: 'X' }, { room: '' },
        { room: 'r'.repeat(31) }, { categoryId: 1.5 }, { categoryId: '1' }, { categoryId: 0 }, { priority: 'URGENT' },
        { status: 'CLOSED' }, { requesterId: 2 }, { assignedTechnicianId: 3 }, { createdAt: '2020-01-01' }, { history: [] },
      ];
      for (const override of bad) {
        await api.post('/api/requests', ali, validRequestBody(override)).expect(400);
      }
    });

    it('rejects a non-existent or deactivated category with 400', async () => {
      await api.post('/api/requests', ali, validRequestBody({ categoryId: 99 })).expect(400);
    });

    it('rejects malformed route IDs with 400 and unknown IDs with 404', async () => {
      for (const path of ['/api/requests/abc', '/api/requests/1.5', '/api/requests/1abc', '/api/requests/abc/cancel']) {
        const call = path.endsWith('cancel') ? api.post(path, ali) : api.get(path, ali);
        await call.expect(400);
      }
      await api.patch('/api/categories/abc', dina, { active: false }).expect(400);
      await api.get('/api/requests/9999', ali).expect(404);
      await api.patch('/api/categories/9999', dina, { active: false }).expect(404);
    });

    it.each([
      'page=0', 'page=-1', 'page=1.5', 'page=abc', 'limit=0', 'limit=51', 'limit=2.5', 'limit=ten', 'status=FINISHED',
      'priority=URGENT', 'categoryId=0', 'categoryId=1.5', 'categoryId=abc', 'unknown=1', 'status=open',
    ])('rejects the invalid query string "%s" with 400', async (query) => {
      await api.get(`/api/requests?${query}`, dina).expect(400);
    });

    it('rejects short resolution notes and reopening reasons, and non-numeric technician IDs', async () => {
      await api.post('/api/requests/5/resolve', usman, { resolutionNote: 'too short' }).expect(400);
      await api.post('/api/requests/4/reopen', ali, { reason: 'short' }).expect(400);
      await assign(dina, 1, 'abc' as unknown as number).expect(400);
      await api.post('/api/requests/1/assign', dina, { technicianId: 3, extra: true }).expect(400);
    });
  });

  // ------------------------------------------------------------------ 5. limits and capacity
  describe('Scenario: sixth active request, fourth technician job, unsupported category', () => {
    it('rejects a sixth active request and adds nothing', async () => {
      await createRequest(ali); // Ali had 4 active requests, now 5
      const before = (await api.get('/api/requests', dina).expect(200)).body.data.pagination.totalItems;
      const response = await api.post('/api/requests', ali, validRequestBody()).expect(409);
      expect(response.body.message).toMatch(/5 active requests/);
      expect((await api.get('/api/requests', dina).expect(200)).body.data.pagination.totalItems).toBe(before);
    });

    it('frees a slot when an active request is cancelled', async () => {
      await createRequest(ali);
      await api.post('/api/requests/1/cancel', ali).expect(200);
      await createRequest(ali);
    });

    it('rejects a fourth ASSIGNED/IN_PROGRESS job for one technician and leaves the history unchanged', async () => {
      const ids: number[] = [];
      for (let i = 0; i < 4; i += 1) {
        ids.push((await createRequest(sara, { categoryId: CATEGORY.itSupport, title: `Network port dead ${i}` })).id);
        if (i === 1) { await api.post(`/api/requests/${ids[0]}/cancel`, sara).expect(200); } // keep Sara under her own limit
      }
      // ids[0] is cancelled; use #1 and #6 (seeded IT Support OPEN requests) plus ids[1], ids[2]
      await assign(dina, 1, ACCOUNTS.zainab.id).expect(200);
      await assign(dina, 6, ACCOUNTS.zainab.id).expect(200);
      await assign(dina, ids[1], ACCOUNTS.zainab.id).expect(200);
      await api.post(`/api/requests/${ids[1]}/start`, zainab).expect(200); // IN_PROGRESS still counts
      const fourth = await assign(dina, ids[2], ACCOUNTS.zainab.id).expect(409);
      expect(fourth.body.message).toMatch(/3 active jobs/);
      expect(await historyOf(dina, ids[2])).toHaveLength(1);
      expect((await api.get(`/api/requests/${ids[2]}`, dina)).body.data).toMatchObject({ status: 'OPEN', assignedTechnicianId: null });
    });

    it('rejects an unsupported category, an unknown technician, and a non-technician user', async () => {
      const electrical = await createRequest(sara, { categoryId: CATEGORY.electrical });
      const unsupported = await assign(dina, electrical.id, ACCOUNTS.bilal.id).expect(409);
      expect(unsupported.body.message).toMatch(/does not support category/);
      await assign(dina, electrical.id, 9999).expect(400);
      await assign(dina, electrical.id, ACCOUNTS.ali.id).expect(400); // a requester is not a technician
      await assign(dina, electrical.id, ACCOUNTS.dina.id).expect(400);
      expect(await historyOf(dina, electrical.id)).toHaveLength(1);
    });
  });

  // ------------------------------------------------------------------ 6. invalid transitions
  describe('Scenario: invalid transitions, unassigned technician, edit/cancel after assignment', () => {
    it('rejects completion before starting and other forbidden transitions with 409', async () => {
      await api.post('/api/requests/2/resolve', usman, { resolutionNote: longNote }).expect(409); // ASSIGNED
      await api.post('/api/requests/2/start', usman).expect(200);
      await api.post('/api/requests/2/start', usman).expect(409); // already IN_PROGRESS
      await api.post('/api/requests/1/start', usman).expect(403); // OPEN request, not his
      await api.post('/api/requests/2/close', ali).expect(409); // not RESOLVED
      await api.post('/api/requests/2/reopen', ali, { reason: 'Reopening a job that is not finished' }).expect(409);
      await assign(dina, 2, ACCOUNTS.usman.id).expect(409); // not OPEN any more
      await api.post('/api/requests/7/cancel', sara).expect(409); // CLOSED is terminal
      await api.post('/api/requests/8/cancel', sara).expect(409); // CANCELLED is terminal
      await api.post('/api/requests/8/close', sara).expect(409);
      expect(await historyOf(dina, 2)).toHaveLength(3); // create, assign, start - the failed calls added nothing
    });

    it('rejects actions by a technician who is not assigned to the request (403) without changing it', async () => {
      await api.post('/api/requests/2/start', bilal).expect(403);
      await api.post('/api/requests/5/resolve', zainab, { resolutionNote: longNote }).expect(403);
      expect((await api.get('/api/requests/5', dina)).body.data.status).toBe('IN_PROGRESS');
      expect(await historyOf(dina, 5)).toHaveLength(3);
    });

    it('rejects editing and cancelling after assignment (409) and keeps the request unchanged', async () => {
      await api.patch('/api/requests/2', ali, { title: 'Changed title after assignment' }).expect(409);
      await api.post('/api/requests/2/cancel', ali).expect(409);
      const details = (await api.get('/api/requests/2', ali)).body.data;
      expect(details.title).toBe('Leaking pipe in washroom');
      expect(details.status).toBe('ASSIGNED');
    });

    it('edits an own OPEN request (trimmed) without touching owner, status, assignment or history', async () => {
      const before = (await api.get('/api/requests/1', ali)).body.data;
      const edited = await api.patch('/api/requests/1', ali, { title: '  Projector will not start at all  ', priority: 'LOW', categoryId: CATEGORY.electrical }).expect(200);
      expect(edited.body.data).toMatchObject({ title: 'Projector will not start at all', priority: 'LOW', categoryId: 1, requesterId: 1, status: 'OPEN', assignedTechnicianId: null });
      expect((await api.get('/api/requests/1', ali)).body.data.history).toEqual(before.history);
    });

    it('rejects prohibited or empty update bodies with 400', async () => {
      for (const body of [{}, { status: 'CLOSED' }, { requesterId: 9 }, { assignedTechnicianId: 3 }, { updatedAt: 'x' }, { history: [] }, { title: 'ab' }, { title: '   ' }]) {
        await api.patch('/api/requests/1', ali, body).expect(400);
      }
    });

    it('cancels an own OPEN request and records the event', async () => {
      const response = await api.post('/api/requests/1/cancel', ali).expect(200);
      expect(response.body.data.status).toBe('CANCELLED');
      const history = await historyOf(ali, 1);
      expect(history[history.length - 1]).toMatchObject({ oldStatus: 'OPEN', newStatus: 'CANCELLED', actorId: ACCOUNTS.ali.id });
    });
  });

  // ------------------------------------------------------------------ 7. reopen
  describe('Scenario: reopening RESOLVED work', () => {
    it('reopens with a reason, clears the assignment and keeps the history', async () => {
      const response = await api.post('/api/requests/4/reopen', ali, { reason: 'The leak came back the next day' }).expect(200);
      expect(response.body.data).toMatchObject({ status: 'OPEN', assignedTechnicianId: null, resolutionNote: null });
      const details = (await api.get('/api/requests/4', ali)).body.data;
      expect(details.assignment).toBeNull();
      expect(details.history.map((e: any) => e.newStatus)).toEqual(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'OPEN']);
      expect(details.history[4]).toMatchObject({ oldStatus: 'RESOLVED', newStatus: 'OPEN', actorId: ACCOUNTS.ali.id, note: 'The leak came back the next day' });
      // Bilal no longer sees it, because the assignment was cleared
      await api.get('/api/requests/4', bilal).expect(403);
    });

    it('rejects a reopen when the owner already has five active requests and changes nothing', async () => {
      await createRequest(ali); // Ali: 5 active (including the RESOLVED request #4)
      const response = await api.post('/api/requests/4/reopen', ali, { reason: 'The leak came back the next day' }).expect(409);
      expect(response.body.message).toMatch(/5 active requests/);
      const details = (await api.get('/api/requests/4', ali)).body.data;
      expect(details.status).toBe('RESOLVED');
      expect(details.assignedTechnicianId).toBe(ACCOUNTS.bilal.id);
      expect(details.history).toHaveLength(4);
    });

    it('lets the owner confirm and close RESOLVED work', async () => {
      await api.post('/api/requests/4/close', ali).expect(200);
      await api.post('/api/requests/4/reopen', ali, { reason: 'Trying to reopen after closing' }).expect(409); // CLOSED is terminal
    });
  });

  // ------------------------------------------------------------------ 8. feedback and attribution
  describe('Scenario: early/duplicate feedback and attribution after reopen and reassignment', () => {
    it('rejects early, foreign, invalid and duplicate feedback', async () => {
      await api.post('/api/requests/4/feedback', ali, { rating: 5 }).expect(409); // RESOLVED, not CLOSED
      await api.post('/api/requests/1/feedback', ali, { rating: 5 }).expect(409); // OPEN
      await api.post('/api/requests/7/feedback', ali, { rating: 5 }).expect(403); // Sara's request
      await api.post('/api/requests/7/feedback', usman, { rating: 5 }).expect(403); // wrong role
      await api.post('/api/requests/7/feedback', sara, { rating: 4 }).expect(409); // duplicate: the seed already holds feedback for #7

      await api.post('/api/requests/4/close', ali).expect(200);
      for (const body of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, {}, { rating: 5, comment: 'x'.repeat(501) }, { rating: 5, comment: '   ' }, { rating: 5, extra: 1 }]) {
        await api.post('/api/requests/4/feedback', ali, body).expect(400);
      }
      await api.post('/api/requests/4/feedback', ali, { rating: 3 }).expect(201);
    });

    it('attributes feedback to the technician who completed the final repair after a reopen and reassignment', async () => {
      const created = await createRequest(sara, { categoryId: CATEGORY.electrical });
      const id = created.id;
      // first attempt by Usman
      await assign(dina, id, ACCOUNTS.usman.id).expect(200);
      await api.post(`/api/requests/${id}/start`, usman).expect(200);
      await api.post(`/api/requests/${id}/resolve`, usman, { resolutionNote: longNote }).expect(200);
      await api.post(`/api/requests/${id}/reopen`, sara, { reason: 'Still sparking after the first repair' }).expect(200);
      // second attempt by Zainab (also supports Electrical)
      await assign(dina, id, ACCOUNTS.zainab.id).expect(200);
      await api.post(`/api/requests/${id}/start`, usman).expect(403); // Usman no longer owns the job
      await api.post(`/api/requests/${id}/start`, zainab).expect(200);
      await api.post(`/api/requests/${id}/resolve`, zainab, { resolutionNote: 'Replaced the whole socket and tested it.' }).expect(200);
      await api.post(`/api/requests/${id}/close`, sara).expect(200);
      const feedback = await api.post(`/api/requests/${id}/feedback`, sara, { rating: 3 }).expect(201);
      expect(feedback.body.data.technicianId).toBe(ACCOUNTS.zainab.id);

      const report = (await api.get('/api/reports/technicians', dina).expect(200)).body.data;
      expect(report.find((t: any) => t.technicianId === ACCOUNTS.zainab.id)).toMatchObject({ feedbackCount: 1, averageRating: 3 });
      expect(report.find((t: any) => t.technicianId === ACCOUNTS.usman.id)).toMatchObject({ feedbackCount: 1, averageRating: 4 }); // seed only
      expect((await historyOf(sara, id)).map((e) => e.newStatus)).toEqual(
        ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
    });
  });

  // ------------------------------------------------------------------ 9. discovery
  describe('Scenario: search, filters, pagination, scoping, categories, seed reset', () => {
    it('paginates newest first, returns totals, and uses defaults page=1 limit=10', async () => {
      const first = (await api.get('/api/requests?limit=3', dina).expect(200)).body.data;
      expect(first.items.map((r: any) => r.id)).toEqual([8, 7, 6]);
      expect(first.pagination).toEqual({ page: 1, limit: 3, totalItems: 8, totalPages: 3 });
      const third = (await api.get('/api/requests?limit=3&page=3', dina).expect(200)).body.data;
      expect(third.items.map((r: any) => r.id)).toEqual([2, 1]);
      const defaults = (await api.get('/api/requests', dina).expect(200)).body.data;
      expect(defaults.pagination).toEqual({ page: 1, limit: 10, totalItems: 8, totalPages: 1 });
      const beyond = (await api.get('/api/requests?page=9', dina).expect(200)).body.data;
      expect(beyond.items).toEqual([]);
      expect((await api.get('/api/requests?limit=50', dina).expect(200)).body.data.pagination.limit).toBe(50);
    });

    it('breaks ties on identical creation time using the larger ID first', async () => {
      const spy = jest.spyOn(Date.prototype, 'toISOString').mockReturnValue('2030-01-01T00:00:00.000Z');
      const a = await createRequest(sara, { title: 'Tie breaker request A' });
      const b = await createRequest(sara, { title: 'Tie breaker request B' });
      spy.mockRestore();
      const list = (await api.get('/api/requests?limit=2', dina).expect(200)).body.data.items.map((r: any) => r.id);
      expect(list).toEqual([b.id, a.id]);
    });

    it('combines case-insensitive title search with category, status and priority filters', async () => {
      const leak = (await api.get('/api/requests?search=LEAK', dina)).body.data;
      expect(leak.items.map((r: any) => r.id).sort()).toEqual([2, 4]);
      const combined = (await api.get('/api/requests?search=leak&categoryId=2&status=ASSIGNED&priority=HIGH', dina)).body.data;
      expect(combined.items.map((r: any) => r.id)).toEqual([2]);
      expect((await api.get('/api/requests?search=leak&status=OPEN', dina)).body.data.pagination.totalItems).toBe(0);
      expect((await api.get('/api/requests?priority=HIGH&status=OPEN', dina)).body.data.items.map((r: any) => r.id)).toEqual([6, 1]);
      expect((await api.get('/api/requests?search=%20%20', dina).expect(200)).body.data.pagination.totalItems).toBe(8);
    });

    it('scopes lists before totals and pagination: requesters own, technicians assigned, dispatchers all', async () => {
      const aliList = (await api.get('/api/requests', ali)).body.data;
      expect(aliList.pagination.totalItems).toBe(4);
      expect(aliList.items.every((r: any) => r.requesterId === ACCOUNTS.ali.id)).toBe(true);
      expect((await api.get('/api/requests?limit=2', ali)).body.data.pagination).toMatchObject({ totalItems: 4, totalPages: 2 });
      expect((await api.get('/api/requests?search=lights', ali)).body.data.pagination.totalItems).toBe(0); // Sara's request

      const usmanList = (await api.get('/api/requests', usman)).body.data;
      expect(usmanList.items.map((r: any) => r.id)).toEqual([7, 5, 2]);
      expect((await api.get('/api/requests', zainab)).body.data.pagination.totalItems).toBe(0);
      expect((await api.get('/api/requests', dina)).body.data.pagination.totalItems).toBe(8);
    });

    it('manages categories: create, duplicate name, update, deactivate; lists active only; keeps history', async () => {
      const created = await api.post('/api/categories', dina, { name: '  Gardening ', description: 'Lawns, hedges and campus gardens.' }).expect(201);
      expect(created.body.data).toMatchObject({ id: 5, name: 'Gardening', active: true });
      await api.post('/api/categories', dina, { name: 'gardening', description: 'Lawns, hedges and campus gardens.' }).expect(409);
      await api.post('/api/categories', dina, { name: 'ab', description: 'Lawns, hedges and campus gardens.' }).expect(400);
      await api.post('/api/categories', dina, { name: 'Roofing', description: 'too short' }).expect(400);
      await api.post('/api/categories', dina, { name: 'Roofing', description: 'Roof repairs and leaks.', active: 'yes' }).expect(400);

      await api.patch('/api/categories/5', dina, { description: 'Lawns, hedges, trees and campus gardens.' }).expect(200);
      await api.patch('/api/categories/5', dina, { name: 'Plumbing' }).expect(409);
      await api.patch('/api/categories/5', dina, {}).expect(400);
      await api.patch('/api/categories/5', dina, { id: 9 }).expect(400);
      await api.patch('/api/categories/5', dina, { active: 'false' }).expect(400);

      const listed = (await api.get('/api/categories', ali).expect(200)).body.data;
      expect(listed.map((c: any) => c.name)).toEqual(['Electrical', 'Plumbing', 'IT Support', 'Furniture', 'Gardening']);

      await api.patch('/api/categories/2', dina, { active: false }).expect(200); // deactivate Plumbing
      expect((await api.get('/api/categories', ali)).body.data.map((c: any) => c.id)).toEqual([1, 3, 4, 5]);
      await api.post('/api/requests', sara, validRequestBody({ categoryId: 2 })).expect(400); // no new requests
      const historical = (await api.get('/api/requests/2', ali).expect(200)).body.data; // history is kept
      expect(historical.categoryId).toBe(2);
      expect((await api.get('/api/requests?categoryId=2', dina)).body.data.pagination.totalItems).toBe(2);
      await api.patch('/api/requests/1', ali, { categoryId: 2 }).expect(400); // cannot move an OPEN request into it
    });

    it('reloads the reproducible seed data (IDs start from 1 again) when the seed command runs', async () => {
      await createRequest(sara);
      await api.post('/api/categories', dina, { name: 'Gardening', description: 'Lawns, hedges and campus gardens.' }).expect(201);
      const summary = await app.get(SeedService).seed();
      expect(summary).toEqual({ users: 6, categories: 4, requests: 8, feedback: 1 });
      const fresh = await api.login(ACCOUNTS.dina);
      expect((await api.get('/api/requests', fresh)).body.data.pagination.totalItems).toBe(8);
      expect((await api.get('/api/categories', fresh)).body.data).toHaveLength(4);
      // tokens of the previous data are still signed by this secret, but the same user IDs exist again
      expect((await api.get('/api/requests/1', fresh)).body.data.title).toBe('Projector not turning on in lecture hall');
    });
  });

  // ------------------------------------------------------------------ 10. cross-cutting
  describe('Scenario: request IDs, success wrapping, error format', () => {
    it('returns X-Request-Id on success and on errors; only successes are wrapped', async () => {
      const ok = await api.get('/api/categories', ali).expect(200);
      expect(ok.body).toEqual({ success: true, data: expect.any(Array), requestId: ok.headers['x-request-id'] });

      const unauthorized = await api.get('/api/categories').expect(401);
      expect(unauthorized.headers['x-request-id']).toBeDefined();
      expect(unauthorized.body.success).toBeUndefined();
      expect(unauthorized.body).toMatchObject({ statusCode: 401, error: 'Unauthorized' });

      const invalid = await api.post('/api/requests', ali, { nope: true }).expect(400);
      expect(invalid.body.success).toBeUndefined();
      expect(invalid.headers['x-request-id']).toBeDefined();

      const missingRoute = await api.get('/api/does-not-exist', ali).expect(404);
      expect(missingRoute.headers['x-request-id']).toBeDefined();

      const created = await api.post('/api/requests', ali, validRequestBody({ title: 'Fresh request here' }));
      expect(created.status).toBe(201); // the interceptor keeps the 201 status
      expect(created.body.data.id).toBeDefined();
    });

    it('never exposes stack traces, password hashes or secrets in any response', async () => {
      const responses = [
        await api.get('/api/users/me', ali), await api.get('/api/requests/1', ali), await api.get('/api/requests/5', ali),
        await api.get('/api/dashboard', dina), await api.get('/api/reports/technicians', dina),
      ];
      for (const response of responses) {
        expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|\$2[aby]\$|stack|JWT_SECRET|test-secret/i);
      }
    });
  });

  // ------------------------------------------------------------------ 11. concurrency
  describe('Scenario: competing requests near a capacity limit', () => {
    it('lets only three of four simultaneous assignments reach one technician; the failed one adds no history', async () => {
      const extraA = await createRequest(sara, { categoryId: CATEGORY.itSupport, title: 'Concurrent job extra A' });
      const extraB = await createRequest(sara, { categoryId: CATEGORY.itSupport, title: 'Concurrent job extra B' });
      const ids = [1, 6, extraA.id, extraB.id]; // four OPEN IT Support requests

      const results = await Promise.all(ids.map((id) => assign(dina, id, ACCOUNTS.zainab.id)));
      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([200, 200, 200, 409]);

      const dashboard = (await api.get('/api/dashboard', zainab).expect(200)).body.data;
      expect(dashboard.currentWorkload.activeJobs).toBe(3);

      for (let i = 0; i < ids.length; i += 1) {
        const details = (await api.get(`/api/requests/${ids[i]}`, dina)).body.data;
        if (results[i].status === 409) {
          expect(details.status).toBe('OPEN');
          expect(details.history).toHaveLength(1);
        } else {
          expect(details.status).toBe('ASSIGNED');
          expect(details.history).toHaveLength(2);
        }
      }
    });

    it('lets only one of four simultaneous creations pass when the requester has 4 active requests', async () => {
      const results = await Promise.all([1, 2, 3, 4].map((n) => api.post('/api/requests', ali, validRequestBody({ title: `Competing request ${n}` }))));
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
      const mine = (await api.get('/api/requests', ali)).body.data;
      expect(mine.pagination.totalItems).toBe(5);
    });

    it('lets only one of several simultaneous registrations with the same email succeed', async () => {
      const body = { fullName: 'Racing User', email: 'race@example.com', password: 'Passw0rdOK' };
      const results = await Promise.all(Array.from({ length: 5 }, () => api.post('/api/auth/register', undefined, body)));
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    });

    it('lets only one of two simultaneous close/reopen actions win and records exactly one event', async () => {
      const [close, reopen] = await Promise.all([
        api.post('/api/requests/4/close', ali),
        api.post('/api/requests/4/reopen', ali, { reason: 'Reopening while someone closes it' }),
      ]);
      expect([close.status, reopen.status].sort()).toEqual([200, 409]);
      expect(await historyOf(ali, 4)).toHaveLength(5);
    });
  });
});
