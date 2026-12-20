import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { Category, NewCategory } from './entities/category.entity';
import { Feedback, NewFeedback } from './entities/feedback.entity';
import { NewServiceRequest, ServiceRequest } from './entities/service-request.entity';
import { NewStatusHistoryEntry, StatusHistoryEntry } from './entities/status-history.entity';
import { NewUser, User } from './entities/user.entity';
import { FixFlowStore } from './fixflow-store.interface';
import { runMigrations } from './migration-runner';

interface UserRow extends QueryResultRow {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  role: Role;
  supported_category_ids: number[];
  created_at: Date | string;
}

interface CategoryRow extends QueryResultRow {
  id: number;
  name: string;
  description: string;
  active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RequestRow extends QueryResultRow {
  id: number;
  title: string;
  description: string;
  category_id: number;
  building: string;
  room: string;
  priority: Priority;
  status: RequestStatus;
  requester_id: number;
  assigned_technician_id: number | null;
  resolution_note: string | null;
  resolved_by_technician_id: number | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface HistoryRow extends QueryResultRow {
  id: number;
  request_id: number;
  old_status: RequestStatus | null;
  new_status: RequestStatus;
  actor_id: number;
  note: string | null;
  created_at: Date | string;
}

interface FeedbackRow extends QueryResultRow {
  id: number;
  request_id: number;
  requester_id: number;
  technician_id: number;
  rating: number;
  comment: string | null;
  created_at: Date | string;
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function userFromRow(row: UserRow): User {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    supportedCategoryIds: row.supported_category_ids,
    createdAt: iso(row.created_at),
  };
}

function categoryFromRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    active: row.active,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function requestFromRow(row: RequestRow): ServiceRequest {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    categoryId: row.category_id,
    building: row.building,
    room: row.room,
    priority: row.priority,
    status: row.status,
    requesterId: row.requester_id,
    assignedTechnicianId: row.assigned_technician_id,
    resolutionNote: row.resolution_note,
    resolvedByTechnicianId: row.resolved_by_technician_id,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function historyFromRow(row: HistoryRow): StatusHistoryEntry {
  return {
    id: row.id,
    requestId: row.request_id,
    oldStatus: row.old_status,
    newStatus: row.new_status,
    actorId: row.actor_id,
    note: row.note,
    createdAt: iso(row.created_at),
  };
}

function feedbackFromRow(row: FeedbackRow): Feedback {
  return {
    id: row.id,
    requestId: row.request_id,
    requesterId: row.requester_id,
    technicianId: row.technician_id,
    rating: row.rating,
    comment: row.comment,
    createdAt: iso(row.created_at),
  };
}

@Injectable()
export class PostgresFixFlowStore implements FixFlowStore, OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;
  private readonly transactionClient = new AsyncLocalStorage<PoolClient>();
  private queueTail: Promise<unknown> = Promise.resolve();

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async onModuleInit(): Promise<void> {
    await runMigrations(this.pool);
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  runExclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queueTail.then(async () => {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [684217]);
        const value = await this.transactionClient.run(client, work);
        await client.query('COMMIT');
        return value;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    });
    this.queueTail = result.then(() => undefined, () => undefined);
    return result;
  }

  async clearAll(): Promise<void> {
    await this.withTransaction(async (client) => {
      await client.query(
        'TRUNCATE TABLE feedback, status_history, service_requests, technician_categories, categories, users RESTART IDENTITY CASCADE',
      );
    });
  }

  async insertUser(data: NewUser): Promise<User> {
    return this.withTransaction(async (client) => {
      const result = await client.query<UserRow>(
        `INSERT INTO users (full_name, email, password_hash, role, created_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING *, ARRAY[]::integer[] AS supported_category_ids`,
        [data.fullName, data.email.trim().toLowerCase(), data.passwordHash, data.role, data.createdAt],
      );
      const user = result.rows[0];
      for (const categoryId of data.supportedCategoryIds) {
        await client.query(
          'INSERT INTO technician_categories (technician_id, category_id) VALUES ($1, $2)',
          [user.id, categoryId],
        );
      }
      return { ...userFromRow(user), supportedCategoryIds: data.supportedCategoryIds };
    });
  }

  async findUserById(id: number): Promise<User | null> {
    const result = await this.query<UserRow>(
      `SELECT u.*, COALESCE(array_agg(tc.category_id ORDER BY tc.category_id)
       FILTER (WHERE tc.category_id IS NOT NULL), '{}') AS supported_category_ids
       FROM users u LEFT JOIN technician_categories tc ON tc.technician_id = u.id
       WHERE u.id = $1 GROUP BY u.id`,
      [id],
    );
    return result.rows[0] ? userFromRow(result.rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const result = await this.query<UserRow>(
      `SELECT u.*, COALESCE(array_agg(tc.category_id ORDER BY tc.category_id)
       FILTER (WHERE tc.category_id IS NOT NULL), '{}') AS supported_category_ids
       FROM users u LEFT JOIN technician_categories tc ON tc.technician_id = u.id
       WHERE lower(u.email) = lower($1) GROUP BY u.id`,
      [email.trim()],
    );
    return result.rows[0] ? userFromRow(result.rows[0]) : null;
  }

  async findUsersByRole(role: Role): Promise<User[]> {
    const result = await this.query<UserRow>(
      `SELECT u.*, COALESCE(array_agg(tc.category_id ORDER BY tc.category_id)
       FILTER (WHERE tc.category_id IS NOT NULL), '{}') AS supported_category_ids
       FROM users u LEFT JOIN technician_categories tc ON tc.technician_id = u.id
       WHERE u.role = $1 GROUP BY u.id ORDER BY u.id`,
      [role],
    );
    return result.rows.map(userFromRow);
  }

  async insertCategory(data: NewCategory): Promise<Category> {
    const result = await this.query<CategoryRow>(
      `INSERT INTO categories (name, description, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [data.name, data.description, data.active, data.createdAt, data.updatedAt],
    );
    return categoryFromRow(result.rows[0]);
  }

  async updateCategory(category: Category): Promise<Category> {
    const result = await this.query<CategoryRow>(
      `UPDATE categories SET name = $2, description = $3, active = $4, created_at = $5, updated_at = $6
       WHERE id = $1 RETURNING *`,
      [category.id, category.name, category.description, category.active, category.createdAt, category.updatedAt],
    );
    if (!result.rows[0]) throw new Error(`Category ${category.id} does not exist`);
    return categoryFromRow(result.rows[0]);
  }

  async findCategoryById(id: number): Promise<Category | null> {
    const result = await this.query<CategoryRow>('SELECT * FROM categories WHERE id = $1', [id]);
    return result.rows[0] ? categoryFromRow(result.rows[0]) : null;
  }

  async findCategoryByName(name: string): Promise<Category | null> {
    const result = await this.query<CategoryRow>('SELECT * FROM categories WHERE lower(name) = lower($1)', [name.trim()]);
    return result.rows[0] ? categoryFromRow(result.rows[0]) : null;
  }

  async findAllCategories(): Promise<Category[]> {
    const result = await this.query<CategoryRow>('SELECT * FROM categories ORDER BY id');
    return result.rows.map(categoryFromRow);
  }

  async insertRequest(data: NewServiceRequest): Promise<ServiceRequest> {
    const result = await this.query<RequestRow>(
      `INSERT INTO service_requests
       (title, description, category_id, building, room, priority, status, requester_id,
        assigned_technician_id, resolution_note, resolved_by_technician_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
      [
        data.title, data.description, data.categoryId, data.building, data.room, data.priority, data.status,
        data.requesterId, data.assignedTechnicianId, data.resolutionNote, data.resolvedByTechnicianId,
        data.createdAt, data.updatedAt,
      ],
    );
    return requestFromRow(result.rows[0]);
  }

  async updateRequest(request: ServiceRequest): Promise<ServiceRequest> {
    const result = await this.query<RequestRow>(
      `UPDATE service_requests SET title = $2, description = $3, category_id = $4, building = $5, room = $6,
       priority = $7, status = $8, requester_id = $9, assigned_technician_id = $10, resolution_note = $11,
       resolved_by_technician_id = $12, created_at = $13, updated_at = $14
       WHERE id = $1 RETURNING *`,
      [
        request.id, request.title, request.description, request.categoryId, request.building, request.room,
        request.priority, request.status, request.requesterId, request.assignedTechnicianId,
        request.resolutionNote, request.resolvedByTechnicianId, request.createdAt, request.updatedAt,
      ],
    );
    if (!result.rows[0]) throw new Error(`Request ${request.id} does not exist`);
    return requestFromRow(result.rows[0]);
  }

  async findRequestById(id: number): Promise<ServiceRequest | null> {
    const result = await this.query<RequestRow>('SELECT * FROM service_requests WHERE id = $1', [id]);
    return result.rows[0] ? requestFromRow(result.rows[0]) : null;
  }

  async findAllRequests(): Promise<ServiceRequest[]> {
    const result = await this.query<RequestRow>('SELECT * FROM service_requests ORDER BY id');
    return result.rows.map(requestFromRow);
  }

  async insertHistoryEntry(data: NewStatusHistoryEntry): Promise<StatusHistoryEntry> {
    const result = await this.query<HistoryRow>(
      `INSERT INTO status_history (request_id, old_status, new_status, actor_id, note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [data.requestId, data.oldStatus, data.newStatus, data.actorId, data.note, data.createdAt],
    );
    return historyFromRow(result.rows[0]);
  }

  async findHistoryByRequestId(requestId: number): Promise<StatusHistoryEntry[]> {
    const result = await this.query<HistoryRow>(
      'SELECT * FROM status_history WHERE request_id = $1 ORDER BY id',
      [requestId],
    );
    return result.rows.map(historyFromRow);
  }

  async insertFeedback(data: NewFeedback): Promise<Feedback> {
    const result = await this.query<FeedbackRow>(
      `INSERT INTO feedback (request_id, requester_id, technician_id, rating, comment, created_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [data.requestId, data.requesterId, data.technicianId, data.rating, data.comment, data.createdAt],
    );
    return feedbackFromRow(result.rows[0]);
  }

  async findFeedbackByRequestId(requestId: number): Promise<Feedback | null> {
    const result = await this.query<FeedbackRow>('SELECT * FROM feedback WHERE request_id = $1', [requestId]);
    return result.rows[0] ? feedbackFromRow(result.rows[0]) : null;
  }

  async findAllFeedback(): Promise<Feedback[]> {
    const result = await this.query<FeedbackRow>('SELECT * FROM feedback ORDER BY id');
    return result.rows.map(feedbackFromRow);
  }

  private query<T extends QueryResultRow>(sql: string, values: unknown[] = []) {
    const client = this.transactionClient.getStore();
    return client ? client.query<T>(sql, values) : this.pool.query<T>(sql, values);
  }

  private async withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const currentClient = this.transactionClient.getStore();
    if (currentClient) return work(currentClient);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await this.transactionClient.run(client, () => work(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
