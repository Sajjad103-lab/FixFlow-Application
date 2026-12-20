import { INestApplication } from '@nestjs/common';
import { CategoriesService } from '../src/categories/categories.service';
import { RequestsService } from '../src/requests/requests.service';
import { FIXFLOW_STORE } from '../src/storage/fixflow-store.token';
import { InMemoryFixFlowStore } from '../src/storage/in-memory-fixflow.store';
import { FakeFixFlowStore } from './fake-fixflow.store';
import { ACCOUNTS, ApiClient, createTestApp, silenceHttpLogs, validRequestBody } from './test-helpers';

/**
 * PROVIDER REPLACEMENT DEMONSTRATION
 * The only change between the two applications below is the binding of the FIXFLOW_STORE token.
 * CategoriesService, RequestsService, the guards and the controllers are exactly the same code.
 */
describe('Provider replacement: FIXFLOW_STORE', () => {
  beforeEach(() => silenceHttpLogs());
  afterEach(() => jest.restoreAllMocks());

  it('uses the in-memory implementation by default (StorageModule binding)', async () => {
    const app = await createTestApp();
    expect(app.get(FIXFLOW_STORE)).toBeInstanceOf(InMemoryFixFlowStore);
    await app.close();
  });

  describe('with the token re-bound to FakeFixFlowStore (test double)', () => {
    let app: INestApplication;
    let api: ApiClient;

    beforeAll(async () => {
      app = await createTestApp(FakeFixFlowStore);
      api = new ApiClient(app);
    });
    afterAll(() => app.close());

    it('injects the fake store into the unchanged business services', () => {
      expect(app.get(FIXFLOW_STORE)).toBeInstanceOf(FakeFixFlowStore);
      expect(app.get(FIXFLOW_STORE)).not.toBeInstanceOf(InMemoryFixFlowStore);
      // The services hold the very same object that the token provides.
      expect((app.get(CategoriesService) as unknown as { store: unknown }).store).toBe(app.get(FIXFLOW_STORE));
      expect((app.get(RequestsService) as unknown as { store: unknown }).store).toBe(app.get(FIXFLOW_STORE));
    });

    it('runs the complete workflow through HTTP on top of the fake store', async () => {
      const store = app.get<FakeFixFlowStore>(FIXFLOW_STORE);
      const dispatcher = await api.login(ACCOUNTS.dina);
      const requester = await api.login(ACCOUNTS.sara);
      const technician = await api.login(ACCOUNTS.usman);

      expect((await api.get('/api/categories', requester).expect(200)).body.data).toHaveLength(4);
      await api.post('/api/categories', dispatcher, { name: 'Gardening', description: 'Lawns, hedges and campus gardens.' }).expect(201);

      const created = (await api.post('/api/requests', requester, validRequestBody()).expect(201)).body.data;
      await api.post(`/api/requests/${created.id}/assign`, dispatcher, { technicianId: ACCOUNTS.usman.id }).expect(200);
      await api.post(`/api/requests/${created.id}/start`, technician).expect(200);
      await api.post(`/api/requests/${created.id}/resolve`, technician, { resolutionNote: 'Replaced the worn-out bearing.' }).expect(200);
      await api.post(`/api/requests/${created.id}/close`, requester).expect(200);
      await api.post(`/api/requests/${created.id}/feedback`, requester, { rating: 4 }).expect(201);

      // Business rules still work: a second feedback is a duplicate, a closed request cannot be cancelled.
      await api.post(`/api/requests/${created.id}/feedback`, requester, { rating: 4 }).expect(409);
      await api.post(`/api/requests/${created.id}/cancel`, requester).expect(409);

      // Proof that the fake was really used:
      expect(store.operationLog).toEqual(expect.arrayContaining(['insertCategory', 'insertRequest', 'insertFeedback', 'runExclusive']));
    });
  });
});
