import { Injectable } from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { Category, NewCategory } from './entities/category.entity';
import { Feedback, NewFeedback } from './entities/feedback.entity';
import { NewServiceRequest, ServiceRequest } from './entities/service-request.entity';
import { NewStatusHistoryEntry, StatusHistoryEntry } from './entities/status-history.entity';
import { NewUser, User } from './entities/user.entity';
import { FixFlowStore } from './fixflow-store.interface';

/** Everything stored here is plain JSON data, so a JSON round-trip is a safe deep copy. */
function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * In-memory implementation of the storage contract.
 * Data lives only while the server process runs. Records are copied on the way in and out,
 * so a service can never change stored data by accident - it has to call an update method.
 */
@Injectable()
export class InMemoryFixFlowStore implements FixFlowStore {
  private users = new Map<number, User>();
  private categories = new Map<number, Category>();
  private requests = new Map<number, ServiceRequest>();
  private historyEntries: StatusHistoryEntry[] = [];
  private feedbackRecords: Feedback[] = [];

  // IDs are unique and stable inside each entity type.
  private nextUserId = 1;
  private nextCategoryId = 1;
  private nextRequestId = 1;
  private nextHistoryId = 1;
  private nextFeedbackId = 1;

  /** The end of the queue of exclusive operations (a simple promise-based mutex). */
  private queueTail: Promise<unknown> = Promise.resolve();

  runExclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queueTail.then(work);
    // The queue continues even if this operation fails, so one error never blocks later requests.
    this.queueTail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async clearAll(): Promise<void> {
    this.users.clear();
    this.categories.clear();
    this.requests.clear();
    this.historyEntries = [];
    this.feedbackRecords = [];
    this.nextUserId = 1;
    this.nextCategoryId = 1;
    this.nextRequestId = 1;
    this.nextHistoryId = 1;
    this.nextFeedbackId = 1;
  }

  // ---------- users ----------
  async insertUser(data: NewUser): Promise<User> {
    const user: User = { ...copy(data), id: this.nextUserId++ };
    this.users.set(user.id, user);
    return copy(user);
  }

  async findUserById(id: number): Promise<User | null> {
    const user = this.users.get(id);
    return user ? copy(user) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const wanted = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === wanted) {
        return copy(user);
      }
    }
    return null;
  }

  async findUsersByRole(role: Role): Promise<User[]> {
    return copy([...this.users.values()].filter((user) => user.role === role));
  }

  // ---------- categories ----------
  async insertCategory(data: NewCategory): Promise<Category> {
    const category: Category = { ...copy(data), id: this.nextCategoryId++ };
    this.categories.set(category.id, category);
    return copy(category);
  }

  async updateCategory(category: Category): Promise<Category> {
    this.categories.set(category.id, copy(category));
    return copy(category);
  }

  async findCategoryById(id: number): Promise<Category | null> {
    const category = this.categories.get(id);
    return category ? copy(category) : null;
  }

  async findCategoryByName(name: string): Promise<Category | null> {
    const wanted = name.trim().toLowerCase();
    for (const category of this.categories.values()) {
      if (category.name.toLowerCase() === wanted) {
        return copy(category);
      }
    }
    return null;
  }

  async findAllCategories(): Promise<Category[]> {
    return copy([...this.categories.values()]);
  }

  // ---------- requests ----------
  async insertRequest(data: NewServiceRequest): Promise<ServiceRequest> {
    const request: ServiceRequest = { ...copy(data), id: this.nextRequestId++ };
    this.requests.set(request.id, request);
    return copy(request);
  }

  async updateRequest(request: ServiceRequest): Promise<ServiceRequest> {
    this.requests.set(request.id, copy(request));
    return copy(request);
  }

  async findRequestById(id: number): Promise<ServiceRequest | null> {
    const request = this.requests.get(id);
    return request ? copy(request) : null;
  }

  async findAllRequests(): Promise<ServiceRequest[]> {
    return copy([...this.requests.values()]);
  }

  // ---------- audit history ----------
  async insertHistoryEntry(data: NewStatusHistoryEntry): Promise<StatusHistoryEntry> {
    const entry: StatusHistoryEntry = { ...copy(data), id: this.nextHistoryId++ };
    this.historyEntries.push(entry);
    return copy(entry);
  }

  async findHistoryByRequestId(requestId: number): Promise<StatusHistoryEntry[]> {
    // Entries are appended in order and IDs only grow, so this list is already chronological.
    return copy(this.historyEntries.filter((entry) => entry.requestId === requestId));
  }

  // ---------- feedback ----------
  async insertFeedback(data: NewFeedback): Promise<Feedback> {
    const feedback: Feedback = { ...copy(data), id: this.nextFeedbackId++ };
    this.feedbackRecords.push(feedback);
    return copy(feedback);
  }

  async findFeedbackByRequestId(requestId: number): Promise<Feedback | null> {
    const feedback = this.feedbackRecords.find((record) => record.requestId === requestId);
    return feedback ? copy(feedback) : null;
  }

  async findAllFeedback(): Promise<Feedback[]> {
    return copy(this.feedbackRecords);
  }
}
