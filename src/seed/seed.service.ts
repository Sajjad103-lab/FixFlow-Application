import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CategoriesService } from '../categories/categories.service';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';
import { UsersService } from '../users/users.service';
import {
  DEMO_PASSWORDS,
  SEED_CATEGORIES,
  SEED_DISPATCHER,
  SEED_REQUESTERS,
  SEED_REQUESTS,
  SEED_TECHNICIANS,
} from './seed-data';

export interface SeedSummary {
  users: number;
  categories: number;
  requests: number;
  feedback: number;
}

/** A fixed start time makes the seeded timestamps (and therefore the newest-first order) reproducible. */
const SEED_START_TIME = Date.parse('2026-11-01T08:00:00.000Z');

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Seed');

  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
    private readonly usersService: UsersService,
    private readonly categoriesService: CategoriesService,
    private readonly configService: ConfigService,
  ) {}

  /** Seed each in-memory startup, or seed PostgreSQL only on its first empty startup. */
  async onApplicationBootstrap(): Promise<void> {
    if (this.configService.get<string>('SEED_ON_STARTUP') === 'false') {
      return;
    }
    if (this.configService.get<string>('DATABASE_URL')?.trim()) {
      const [requesters, technicians, dispatchers, categories, requests] = await Promise.all([
        this.store.findUsersByRole(Role.REQUESTER),
        this.store.findUsersByRole(Role.TECHNICIAN),
        this.store.findUsersByRole(Role.DISPATCHER),
        this.store.findAllCategories(),
        this.store.findAllRequests(),
      ]);
      if (requesters.length || technicians.length || dispatchers.length || categories.length || requests.length) {
        this.logger.log('Database already contains data; startup seed skipped');
        return;
      }
    }
    const summary = await this.seed();
    this.logger.log(
      `Seed data loaded: ${summary.users} users, ${summary.categories} categories, ${summary.requests} requests, ${summary.feedback} feedback`,
    );
  }

  /** Clears the store and loads the reproducible demo data (IDs always start again from 1). */
  async seed(): Promise<SeedSummary> {
    await this.store.clearAll();

    const categoryIdByName = new Map<string, number>();
    for (const definition of SEED_CATEGORIES) {
      const category = await this.categoriesService.create({ ...definition, active: true });
      categoryIdByName.set(category.name, category.id);
    }

    const userIdByEmail = new Map<string, number>();
    for (const requester of SEED_REQUESTERS) {
      const user = await this.usersService.createUser({ ...requester, password: DEMO_PASSWORDS.requester, role: Role.REQUESTER });
      userIdByEmail.set(user.email, user.id);
    }
    for (const technician of SEED_TECHNICIANS) {
      const user = await this.usersService.createUser({
        fullName: technician.fullName,
        email: technician.email,
        password: DEMO_PASSWORDS.technician,
        role: Role.TECHNICIAN,
        supportedCategoryIds: technician.supportedCategoryNames.map((name) => categoryIdByName.get(name) as number),
      });
      userIdByEmail.set(user.email, user.id);
    }
    const dispatcher = await this.usersService.createUser({
      ...SEED_DISPATCHER,
      password: DEMO_PASSWORDS.dispatcher,
      role: Role.DISPATCHER,
    });
    userIdByEmail.set(dispatcher.email, dispatcher.id);

    let feedbackCount = 0;
    let minuteOffset = 0;
    const nextTimestamp = () => new Date(SEED_START_TIME + minuteOffset++ * 60_000).toISOString();

    for (const definition of SEED_REQUESTS) {
      const requesterId = userIdByEmail.get(definition.requesterEmail) as number;
      const technicianId = definition.technicianEmail ? (userIdByEmail.get(definition.technicianEmail) as number) : null;

      // The same chain of events that the API would record, ending in the wanted final status.
      const path = this.statusPathFor(definition.finalStatus);
      const createdAt = nextTimestamp();
      const request = await this.store.insertRequest({
        title: definition.title,
        description: definition.description,
        categoryId: categoryIdByName.get(definition.categoryName) as number,
        building: definition.building,
        room: definition.room,
        priority: definition.priority,
        status: RequestStatus.OPEN,
        requesterId,
        assignedTechnicianId: null,
        resolutionNote: null,
        resolvedByTechnicianId: null,
        createdAt,
        updatedAt: createdAt,
      });
      await this.store.insertHistoryEntry({
        requestId: request.id, oldStatus: null, newStatus: RequestStatus.OPEN, actorId: requesterId, note: null, createdAt,
      });

      let previousStatus = RequestStatus.OPEN;
      for (const nextStatus of path) {
        const when = nextTimestamp();
        const isRequesterAction = nextStatus === RequestStatus.CANCELLED || nextStatus === RequestStatus.CLOSED;
        const actorId = nextStatus === RequestStatus.ASSIGNED ? dispatcher.id : isRequesterAction ? requesterId : (technicianId as number);
        const note = nextStatus === RequestStatus.RESOLVED ? 'Repair completed and tested; everything works as expected.' : null;
        request.status = nextStatus;
        request.updatedAt = when;
        if (nextStatus === RequestStatus.ASSIGNED) request.assignedTechnicianId = technicianId;
        if (nextStatus === RequestStatus.RESOLVED) {
          request.resolutionNote = note;
          request.resolvedByTechnicianId = technicianId;
        }
        await this.store.updateRequest(request);
        await this.store.insertHistoryEntry({
          requestId: request.id, oldStatus: previousStatus, newStatus: nextStatus, actorId, note, createdAt: when,
        });
        previousStatus = nextStatus;
      }

      if (definition.feedbackRating !== undefined && technicianId !== null) {
        await this.store.insertFeedback({
          requestId: request.id,
          requesterId,
          technicianId,
          rating: definition.feedbackRating,
          comment: 'Fixed quickly, thank you.',
          createdAt: nextTimestamp(),
        });
        feedbackCount += 1;
      }
    }

    return {
      users: userIdByEmail.size,
      categories: categoryIdByName.size,
      requests: SEED_REQUESTS.length,
      feedback: feedbackCount,
    };
  }

  private statusPathFor(finalStatus: RequestStatus): RequestStatus[] {
    switch (finalStatus) {
      case RequestStatus.OPEN:
        return [];
      case RequestStatus.CANCELLED:
        return [RequestStatus.CANCELLED];
      case RequestStatus.ASSIGNED:
        return [RequestStatus.ASSIGNED];
      case RequestStatus.IN_PROGRESS:
        return [RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS];
      case RequestStatus.RESOLVED:
        return [RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS, RequestStatus.RESOLVED];
      case RequestStatus.CLOSED:
        return [RequestStatus.ASSIGNED, RequestStatus.IN_PROGRESS, RequestStatus.RESOLVED, RequestStatus.CLOSED];
    }
  }
}
