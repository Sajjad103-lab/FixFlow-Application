import { Category, NewCategory } from './entities/category.entity';
import { Feedback, NewFeedback } from './entities/feedback.entity';
import { NewServiceRequest, ServiceRequest } from './entities/service-request.entity';
import { NewStatusHistoryEntry, StatusHistoryEntry } from './entities/status-history.entity';
import { NewUser, User } from './entities/user.entity';
import { Role } from '../common/enums/role.enum';

/**
 * The typed storage contract. Business services only know this interface,
 * so storage can be replaced by the in-memory implementation, PostgreSQL, or a
 * test fake without editing any service.
 */
export interface FixFlowStore {
  /**
   * Runs `work` while no other exclusive operation is running.
   * Services use it so that "check a rule, then update" cannot be interleaved with another request.
   * Do not call runExclusive from inside `work` (that would wait for itself).
   */
  runExclusive<T>(work: () => Promise<T>): Promise<T>;

  /** Removes all data and restarts the ID counters (used by the seed command). */
  clearAll(): Promise<void>;

  insertUser(data: NewUser): Promise<User>;
  findUserById(id: number): Promise<User | null>;
  findUserByEmail(email: string): Promise<User | null>;
  findUsersByRole(role: Role): Promise<User[]>;

  insertCategory(data: NewCategory): Promise<Category>;
  updateCategory(category: Category): Promise<Category>;
  findCategoryById(id: number): Promise<Category | null>;
  findCategoryByName(name: string): Promise<Category | null>; // case-insensitive
  findAllCategories(): Promise<Category[]>;

  insertRequest(data: NewServiceRequest): Promise<ServiceRequest>;
  updateRequest(request: ServiceRequest): Promise<ServiceRequest>;
  findRequestById(id: number): Promise<ServiceRequest | null>;
  findAllRequests(): Promise<ServiceRequest[]>;

  insertHistoryEntry(data: NewStatusHistoryEntry): Promise<StatusHistoryEntry>;
  findHistoryByRequestId(requestId: number): Promise<StatusHistoryEntry[]>; // oldest first

  insertFeedback(data: NewFeedback): Promise<Feedback>;
  findFeedbackByRequestId(requestId: number): Promise<Feedback | null>;
  findAllFeedback(): Promise<Feedback[]>;
}
