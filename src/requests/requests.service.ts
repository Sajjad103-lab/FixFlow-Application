import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { lifecycleTrace } from '../common/context/lifecycle-trace';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { CategoriesService } from '../categories/categories.service';
import { ServiceRequest } from '../storage/entities/service-request.entity';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';
import { UsersService } from '../users/users.service';
import { AssignRequestDto } from './dto/assign-request.dto';
import { CreateRequestDto } from './dto/create-request.dto';
import { ListRequestsQueryDto } from './dto/list-requests-query.dto';
import { ReopenRequestDto } from './dto/reopen-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { RequestAccessService } from './request-access.service';
import {
  assertTransitionAllowed,
  isActiveStatus,
  isTechnicianWorkloadStatus,
  MAX_ACTIVE_JOBS_PER_TECHNICIAN,
  MAX_ACTIVE_REQUESTS_PER_REQUESTER,
} from './request-rules';
import { PaginatedRequests, RequestDetailsResponse, RequestResponse } from './request-response.types';

/**
 * All request business rules live here (controllers only handle HTTP).
 *
 * Concurrency strategy: every operation that reads, checks a rule and then writes runs inside
 * store.runExclusive(...). The record is (re)read INSIDE that block, so a competing request can never
 * act on a stale status or slip past a capacity limit. All checks happen before the first write,
 * so a rejected operation changes nothing and adds no history. No request data is kept in service fields.
 */
@Injectable()
export class RequestsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
    private readonly categoriesService: CategoriesService,
    private readonly usersService: UsersService,
    private readonly accessService: RequestAccessService,
  ) {}

  // ---------------------------------------------------------------- create / edit / cancel

  createRequest(actor: AuthenticatedUser, dto: CreateRequestDto): Promise<RequestResponse> {
    lifecycleTrace('SERVICE      RequestsService.createRequest: business rules run inside the exclusive block');
    return this.store.runExclusive(async () => {
      await this.categoriesService.requireActiveCategory(dto.categoryId);

      const allRequests = await this.store.findAllRequests();
      const activeCount = this.countActiveRequestsOfRequester(allRequests, actor.id);
      if (activeCount >= MAX_ACTIVE_REQUESTS_PER_REQUESTER) {
        throw new ConflictException(
          `You already have ${MAX_ACTIVE_REQUESTS_PER_REQUESTER} active requests. Close or cancel one before creating another.`,
        );
      }

      const now = new Date().toISOString();
      const request = await this.store.insertRequest({
        title: dto.title,
        description: dto.description,
        categoryId: dto.categoryId,
        building: dto.building,
        room: dto.room,
        priority: dto.priority,
        status: RequestStatus.OPEN,
        requesterId: actor.id,
        assignedTechnicianId: null,
        resolutionNote: null,
        resolvedByTechnicianId: null,
        createdAt: now,
        updatedAt: now,
      });
      await this.store.insertHistoryEntry({
        requestId: request.id,
        oldStatus: null,
        newStatus: RequestStatus.OPEN,
        actorId: actor.id,
        note: null,
        createdAt: now,
      });
      return this.toRequestResponse(request);
    });
  }

  /** Edits submitted fields. Owner only, OPEN only. Owner, status, assignment and history are never changed. */
  updateRequest(actor: AuthenticatedUser, requestId: number, dto: UpdateRequestDto): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsOwner(actor, request, 'edit it');
      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(`Only OPEN requests can be edited (this request is ${request.status})`);
      }
      if (dto.categoryId !== undefined && dto.categoryId !== request.categoryId) {
        await this.categoriesService.requireActiveCategory(dto.categoryId);
      }

      const updated: ServiceRequest = { ...request, updatedAt: new Date().toISOString() };
      if (dto.title !== undefined) updated.title = dto.title;
      if (dto.description !== undefined) updated.description = dto.description;
      if (dto.categoryId !== undefined) updated.categoryId = dto.categoryId;
      if (dto.building !== undefined) updated.building = dto.building;
      if (dto.room !== undefined) updated.room = dto.room;
      if (dto.priority !== undefined) updated.priority = dto.priority;
      return this.toRequestResponse(await this.store.updateRequest(updated));
    });
  }

  cancelRequest(actor: AuthenticatedUser, requestId: number): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsOwner(actor, request, 'cancel it');
      assertTransitionAllowed(request.status, RequestStatus.CANCELLED);
      return this.toRequestResponse(await this.applyStatusChange(request, RequestStatus.CANCELLED, actor.id, null));
    });
  }

  // ---------------------------------------------------------------- dispatch workflow

  /** OPEN -> ASSIGNED (dispatcher). Checks technician existence, category support and the 3-job capacity. */
  assignRequest(actor: AuthenticatedUser, requestId: number, dto: AssignRequestDto): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      assertTransitionAllowed(request.status, RequestStatus.ASSIGNED);

      const technician = await this.usersService.findById(dto.technicianId);
      if (!technician || technician.role !== Role.TECHNICIAN) {
        throw new BadRequestException(`Technician ${dto.technicianId} does not exist`);
      }
      if (!technician.supportedCategoryIds.includes(request.categoryId)) {
        throw new ConflictException(
          `Technician ${technician.id} does not support category ${request.categoryId}, so this request cannot be assigned to them`,
        );
      }

      const allRequests = await this.store.findAllRequests();
      const currentJobs = allRequests.filter(
        (other) => other.assignedTechnicianId === technician.id && isTechnicianWorkloadStatus(other.status),
      ).length;
      if (currentJobs >= MAX_ACTIVE_JOBS_PER_TECHNICIAN) {
        throw new ConflictException(
          `Technician ${technician.id} already has ${MAX_ACTIVE_JOBS_PER_TECHNICIAN} active jobs (ASSIGNED or IN_PROGRESS)`,
        );
      }

      const updated = await this.applyStatusChange(
        request,
        RequestStatus.ASSIGNED,
        actor.id,
        `Assigned to technician ${technician.id} (${technician.fullName})`,
        { assignedTechnicianId: technician.id },
      );
      return this.toRequestResponse(updated);
    });
  }

  /** ASSIGNED -> IN_PROGRESS (the assigned technician only). */
  startRequest(actor: AuthenticatedUser, requestId: number): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsAssignedTechnician(actor, request, 'start it');
      assertTransitionAllowed(request.status, RequestStatus.IN_PROGRESS);
      return this.toRequestResponse(await this.applyStatusChange(request, RequestStatus.IN_PROGRESS, actor.id, null));
    });
  }

  /** IN_PROGRESS -> RESOLVED (the assigned technician only). Remembers who completed the repair. */
  resolveRequest(actor: AuthenticatedUser, requestId: number, dto: ResolveRequestDto): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsAssignedTechnician(actor, request, 'complete it');
      assertTransitionAllowed(request.status, RequestStatus.RESOLVED);
      const updated = await this.applyStatusChange(request, RequestStatus.RESOLVED, actor.id, dto.resolutionNote, {
        resolutionNote: dto.resolutionNote,
        resolvedByTechnicianId: actor.id,
      });
      return this.toRequestResponse(updated);
    });
  }

  /** RESOLVED -> CLOSED (the owning requester confirms the work). */
  closeRequest(actor: AuthenticatedUser, requestId: number): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsOwner(actor, request, 'close it');
      assertTransitionAllowed(request.status, RequestStatus.CLOSED);
      return this.toRequestResponse(await this.applyStatusChange(request, RequestStatus.CLOSED, actor.id, null));
    });
  }

  /**
   * RESOLVED -> OPEN (the owning requester). Clears the current assignment; history is kept.
   * Interpretation of the 5-active-request rule: a RESOLVED request is still "active", so if the owner
   * already has five active requests (counting this one) the reopen is rejected with 409.
   */
  reopenRequest(actor: AuthenticatedUser, requestId: number, dto: ReopenRequestDto): Promise<RequestResponse> {
    return this.store.runExclusive(async () => {
      const request = await this.getRequestOrFail(requestId);
      this.accessService.assertIsOwner(actor, request, 'reopen it');
      assertTransitionAllowed(request.status, RequestStatus.OPEN);

      const allRequests = await this.store.findAllRequests();
      const activeCount = this.countActiveRequestsOfRequester(allRequests, actor.id);
      if (activeCount >= MAX_ACTIVE_REQUESTS_PER_REQUESTER) {
        throw new ConflictException(
          `You already have ${MAX_ACTIVE_REQUESTS_PER_REQUESTER} active requests, so this request cannot be reopened`,
        );
      }

      const updated = await this.applyStatusChange(request, RequestStatus.OPEN, actor.id, dto.reason, {
        assignedTechnicianId: null,
        resolutionNote: null,
        resolvedByTechnicianId: null,
      });
      return this.toRequestResponse(updated);
    });
  }

  // ---------------------------------------------------------------- reading

  /** Scope first (so totals are correct), then filter, sort newest first (ID tie-breaker), then paginate. */
  async listRequests(actor: AuthenticatedUser, query: ListRequestsQueryDto): Promise<PaginatedRequests> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const searchText = query.search?.toLowerCase() ?? '';

    const allRequests = await this.store.findAllRequests();
    const matching = allRequests
      .filter((request) => this.accessService.canView(actor, request))
      .filter((request) => searchText === '' || request.title.toLowerCase().includes(searchText))
      .filter((request) => query.categoryId === undefined || request.categoryId === query.categoryId)
      .filter((request) => query.status === undefined || request.status === query.status)
      .filter((request) => query.priority === undefined || request.priority === query.priority)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id - a.id));

    const start = (page - 1) * limit;
    return {
      items: matching.slice(start, start + limit).map((request) => this.toRequestResponse(request)),
      pagination: { page, limit, totalItems: matching.length, totalPages: Math.ceil(matching.length / limit) },
    };
  }

  /** Request + assignment + chronological history (+ feedback), only for people who may see the request. */
  async getRequestDetails(actor: AuthenticatedUser, requestId: number): Promise<RequestDetailsResponse> {
    const request = await this.getRequestOrFail(requestId);
    this.accessService.assertCanView(actor, request);

    const history = await this.store.findHistoryByRequestId(requestId);
    const feedback = await this.store.findFeedbackByRequestId(requestId);
    let assignment: RequestDetailsResponse['assignment'] = null;
    if (request.assignedTechnicianId !== null) {
      const technician = await this.usersService.findById(request.assignedTechnicianId);
      assignment = {
        technicianId: request.assignedTechnicianId,
        technicianName: technician ? technician.fullName : 'Unknown technician',
      };
    }

    return {
      ...this.toRequestResponse(request),
      assignment,
      history: history.map((entry) => ({
        id: entry.id,
        oldStatus: entry.oldStatus,
        newStatus: entry.newStatus,
        actorId: entry.actorId,
        note: entry.note,
        createdAt: entry.createdAt,
      })),
      feedback: feedback ? { rating: feedback.rating, comment: feedback.comment, createdAt: feedback.createdAt } : null,
    };
  }

  // ---------------------------------------------------------------- helpers

  private async getRequestOrFail(requestId: number): Promise<ServiceRequest> {
    const request = await this.store.findRequestById(requestId);
    if (!request) {
      throw new NotFoundException(`Request ${requestId} was not found`);
    }
    return request;
  }

  private countActiveRequestsOfRequester(allRequests: ServiceRequest[], requesterId: number): number {
    return allRequests.filter((request) => request.requesterId === requesterId && isActiveStatus(request.status)).length;
  }

  /** The single place where a status changes: saves the request and appends the audit event together. */
  private async applyStatusChange(
    request: ServiceRequest,
    newStatus: RequestStatus,
    actorId: number,
    note: string | null,
    changes: Partial<ServiceRequest> = {},
  ): Promise<ServiceRequest> {
    const now = new Date().toISOString();
    const updated: ServiceRequest = { ...request, ...changes, status: newStatus, updatedAt: now };
    await this.store.updateRequest(updated);
    await this.store.insertHistoryEntry({
      requestId: request.id,
      oldStatus: request.status,
      newStatus,
      actorId,
      note,
      createdAt: now,
    });
    return updated;
  }

  private toRequestResponse(request: ServiceRequest): RequestResponse {
    return {
      id: request.id,
      title: request.title,
      description: request.description,
      categoryId: request.categoryId,
      building: request.building,
      room: request.room,
      priority: request.priority,
      status: request.status,
      requesterId: request.requesterId,
      assignedTechnicianId: request.assignedTechnicianId,
      resolutionNote: request.resolutionNote,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    };
  }
}
