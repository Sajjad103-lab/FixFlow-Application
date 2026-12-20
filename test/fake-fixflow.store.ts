import { Role } from '../src/common/enums/role.enum';
import { Category, NewCategory } from '../src/storage/entities/category.entity';
import { Feedback, NewFeedback } from '../src/storage/entities/feedback.entity';
import { NewServiceRequest, ServiceRequest } from '../src/storage/entities/service-request.entity';
import { NewStatusHistoryEntry, StatusHistoryEntry } from '../src/storage/entities/status-history.entity';
import { NewUser, User } from '../src/storage/entities/user.entity';
import { FixFlowStore } from '../src/storage/fixflow-store.interface';

/**
 * A second, deliberately different implementation of the storage contract.
 * It keeps plain arrays instead of Maps, and records the name of every operation in `operationLog`.
 * Used by provider-replacement.e2e-spec.ts to prove that the business services work with any
 * implementation bound to FIXFLOW_STORE - no service code is changed.
 */
export class FakeFixFlowStore implements FixFlowStore {
  readonly operationLog: string[] = [];
  private users: User[] = [];
  private categories: Category[] = [];
  private requests: ServiceRequest[] = [];
  private history: StatusHistoryEntry[] = [];
  private feedback: Feedback[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  runExclusive<T>(work: () => Promise<T>): Promise<T> {
    this.operationLog.push('runExclusive');
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  async clearAll() { this.log('clearAll'); this.users = []; this.categories = []; this.requests = []; this.history = []; this.feedback = []; }

  async insertUser(data: NewUser) { this.log('insertUser'); return this.add(this.users, data); }
  async findUserById(id: number) { return this.pick(this.users.find((u) => u.id === id)); }
  async findUserByEmail(email: string) { return this.pick(this.users.find((u) => u.email === email.trim().toLowerCase())); }
  async findUsersByRole(role: Role) { return this.users.filter((u) => u.role === role).map((u) => ({ ...u })); }

  async insertCategory(data: NewCategory) { this.log('insertCategory'); return this.add(this.categories, data); }
  async updateCategory(category: Category) { this.replace(this.categories, category); return { ...category }; }
  async findCategoryById(id: number) { return this.pick(this.categories.find((c) => c.id === id)); }
  async findCategoryByName(name: string) { return this.pick(this.categories.find((c) => c.name.toLowerCase() === name.trim().toLowerCase())); }
  async findAllCategories() { return this.categories.map((c) => ({ ...c })); }

  async insertRequest(data: NewServiceRequest) { this.log('insertRequest'); return this.add(this.requests, data); }
  async updateRequest(request: ServiceRequest) { this.replace(this.requests, request); return { ...request }; }
  async findRequestById(id: number) { return this.pick(this.requests.find((r) => r.id === id)); }
  async findAllRequests() { return this.requests.map((r) => ({ ...r })); }

  async insertHistoryEntry(data: NewStatusHistoryEntry) { return this.add(this.history, data); }
  async findHistoryByRequestId(requestId: number) { return this.history.filter((h) => h.requestId === requestId).map((h) => ({ ...h })); }

  async insertFeedback(data: NewFeedback) { this.log('insertFeedback'); return this.add(this.feedback, data); }
  async findFeedbackByRequestId(requestId: number) { return this.pick(this.feedback.find((f) => f.requestId === requestId)); }
  async findAllFeedback() { return this.feedback.map((f) => ({ ...f })); }

  // Small helpers: ids are "highest id so far + 1", which restarts at 1 after clearAll.
  private add<T extends { id: number }>(list: T[], data: Omit<T, 'id'>): T {
    const record = { ...data, id: list.reduce((highest, item) => Math.max(highest, item.id), 0) + 1 } as T;
    list.push(record);
    return { ...record };
  }
  private replace<T extends { id: number }>(list: T[], record: T): void {
    const index = list.findIndex((item) => item.id === record.id);
    list[index] = { ...record };
  }
  private pick<T>(record: T | undefined): T | null { return record ? { ...record } : null; }
  private log(operation: string): void { this.operationLog.push(operation); }
}
