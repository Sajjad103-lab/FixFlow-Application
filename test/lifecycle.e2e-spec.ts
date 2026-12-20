import { INestApplication, Logger } from '@nestjs/common';
import { ACCOUNTS, ApiClient, createTestApp, validRequestBody } from './test-helpers';

/**
 * Lifecycle evidence: POST /api/requests is instrumented (LIFECYCLE_TRACE=true).
 * The tests check the order of the trace lines for a success, a 401 and a 400.
 */
describe('Request lifecycle on the instrumented route POST /api/requests', () => {
  let app: INestApplication;
  let api: ApiClient;
  let lines: string[];

  /** Returns the trace stages (e.g. "GUARD JwtAuthGuard") for requests, ignoring the request ID. */
  const stages = () =>
    lines.filter((l) => /#\d+ /.test(l)).map((l) => l.replace(/^\[[^\]]+\] #\d+ /, '').replace(/\s+/g, ' ').trim());

  beforeAll(async () => {
    process.env.LIFECYCLE_TRACE = 'true';
    jest.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => { lines.push(String(message)); });
    lines = [];
    app = await createTestApp();
    api = new ApiClient(app);
  });
  afterAll(async () => {
    process.env.LIFECYCLE_TRACE = 'false';
    await app.close();
    jest.restoreAllMocks();
  });
  beforeEach(() => { lines = []; });

  it('success: middleware -> guards -> interceptor -> pipe -> controller -> service -> interceptor -> response finished', async () => {
    const token = await api.login(ACCOUNTS.sara);
    lines = [];
    await api.post('/api/requests', token, validRequestBody()).expect(201);
    expect(stages().map((s) => s.split(':')[0])).toEqual([
      'MIDDLEWARE RequestIdMiddleware', 'GUARD JwtAuthGuard', 'GUARD JwtAuthGuard', 'GUARD RolesGuard',
      'INTERCEPTOR ResponseWrapperInterceptor', 'PIPE ValidationPipe', 'PIPE ValidationPipe',
      'CONTROLLER RequestsController.create', 'SERVICE RequestsService.createRequest',
      'INTERCEPTOR ResponseWrapperInterceptor', 'MIDDLEWARE response finished with status 201',
    ]);
  });

  it('401: the guard stops the request; pipes, controller, service and interceptor are skipped, but the final log still happens', async () => {
    await api.post('/api/requests', undefined, validRequestBody()).expect(401);
    const names = stages();
    expect(names.some((s) => s.startsWith('INTERCEPTOR') || s.startsWith('PIPE') || s.startsWith('CONTROLLER') || s.startsWith('SERVICE'))).toBe(false);
    expect(names[names.length - 1]).toBe('MIDDLEWARE response finished with status 401');
    expect(lines.some((l) => /^POST \/api\/requests 401 /.test(l))).toBe(true);
  });

  it('400: the interceptor is entered, the pipe rejects, controller and service are skipped, the error passes the interceptor unwrapped', async () => {
    const token = await api.login(ACCOUNTS.sara);
    lines = [];
    await api.post('/api/requests', token, { title: 'x' }).expect(400);
    const names = stages().map((s) => s.split(':')[0]);
    expect(names).toEqual([
      'MIDDLEWARE RequestIdMiddleware', 'GUARD JwtAuthGuard', 'GUARD JwtAuthGuard', 'GUARD RolesGuard',
      'INTERCEPTOR ResponseWrapperInterceptor', 'PIPE ValidationPipe', 'PIPE ValidationPipe',
      'INTERCEPTOR ResponseWrapperInterceptor', 'MIDDLEWARE response finished with status 400',
    ]);
    expect(stages()[7]).toMatch(/error path/);
    expect(lines.some((l) => /^POST \/api\/requests 400 /.test(l))).toBe(true);
  });

  it('other routes are not traced', async () => {
    const token = await api.login(ACCOUNTS.sara);
    lines = [];
    await api.get('/api/requests', token).expect(200);
    expect(stages()).toEqual([]);
  });
});
