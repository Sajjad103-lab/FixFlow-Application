import { beforeEach, describe, expect, it } from '@jest/globals';
import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { InMemoryFixFlowStore } from './in-memory-fixflow.store';

describe('InMemoryFixFlowStore', () => {
  let store: InMemoryFixFlowStore;

  const newUser = (email: string) => ({
    fullName: 'Test User', email, passwordHash: 'hash', role: Role.REQUESTER, supportedCategoryIds: [], createdAt: 'now',
  });

  beforeEach(() => {
    store = new InMemoryFixFlowStore();
  });

  it('gives unique, stable IDs that start at 1 for every entity type', async () => {
    const first = await store.insertUser(newUser('a@test.com'));
    const second = await store.insertUser(newUser('b@test.com'));
    const category = await store.insertCategory({ name: 'Electrical', description: 'desc', active: true, createdAt: 'n', updatedAt: 'n' });
    expect([first.id, second.id, category.id]).toEqual([1, 2, 1]);
  });

  it('finds users by email ignoring case and surrounding spaces', async () => {
    await store.insertUser(newUser('a@test.com'));
    expect((await store.findUserByEmail('  A@TEST.com '))?.id).toBe(1);
  });

  it('returns copies, so changing a returned record does not change the stored one', async () => {
    const saved = await store.insertUser(newUser('a@test.com'));
    saved.fullName = 'Changed Outside';
    expect((await store.findUserById(1))?.fullName).toBe('Test User');
  });

  it('returns history entries in the order they were added', async () => {
    const base = { requestId: 1, oldStatus: null, newStatus: RequestStatus.OPEN, actorId: 1, note: null, createdAt: 'n' };
    await store.insertHistoryEntry(base);
    await store.insertHistoryEntry({ ...base, oldStatus: RequestStatus.OPEN, newStatus: RequestStatus.ASSIGNED });
    const history = await store.findHistoryByRequestId(1);
    expect(history.map((entry) => entry.newStatus)).toEqual([RequestStatus.OPEN, RequestStatus.ASSIGNED]);
  });

  it('runExclusive never runs two operations at the same time and keeps their order', async () => {
    const events: string[] = [];
    const slowTask = (name: string, delayMs: number) =>
      store.runExclusive(async () => {
        events.push(`${name}:start`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        events.push(`${name}:end`);
        return name;
      });

    const results = await Promise.all([slowTask('A', 30), slowTask('B', 5), slowTask('C', 1)]);
    expect(results).toEqual(['A', 'B', 'C']);
    expect(events).toEqual(['A:start', 'A:end', 'B:start', 'B:end', 'C:start', 'C:end']);
  });

  it('keeps working after an exclusive operation fails', async () => {
    await expect(store.runExclusive(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(store.runExclusive(async () => 'still works')).resolves.toBe('still works');
  });

  it('clearAll removes the data and restarts the ID counters', async () => {
    await store.insertRequest({
      title: 'Title', description: 'Description', categoryId: 1, building: 'B', room: '1', priority: Priority.LOW,
      status: RequestStatus.OPEN, requesterId: 1, assignedTechnicianId: null, resolutionNote: null,
      resolvedByTechnicianId: null, createdAt: 'n', updatedAt: 'n',
    });
    await store.clearAll();
    expect(await store.findAllRequests()).toEqual([]);
    expect((await store.insertUser(newUser('a@test.com'))).id).toBe(1);
  });
});
