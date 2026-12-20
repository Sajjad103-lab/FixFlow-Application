import { ConflictException } from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';

export const MAX_ACTIVE_REQUESTS_PER_REQUESTER = 5;
export const MAX_ACTIVE_JOBS_PER_TECHNICIAN = 3;

/** "Active" request = any status except CLOSED and CANCELLED (counts against the requester limit). */
export function isActiveStatus(status: RequestStatus): boolean {
  return status !== RequestStatus.CLOSED && status !== RequestStatus.CANCELLED;
}

/** A technician's workload = jobs that are ASSIGNED or IN_PROGRESS (counts against the technician capacity). */
export function isTechnicianWorkloadStatus(status: RequestStatus): boolean {
  return status === RequestStatus.ASSIGNED || status === RequestStatus.IN_PROGRESS;
}

/** The only permitted status transitions. Everything not listed is forbidden; CLOSED and CANCELLED are terminal. */
export const ALLOWED_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  [RequestStatus.OPEN]: [RequestStatus.ASSIGNED, RequestStatus.CANCELLED],
  [RequestStatus.ASSIGNED]: [RequestStatus.IN_PROGRESS],
  [RequestStatus.IN_PROGRESS]: [RequestStatus.RESOLVED],
  [RequestStatus.RESOLVED]: [RequestStatus.CLOSED, RequestStatus.OPEN],
  [RequestStatus.CLOSED]: [],
  [RequestStatus.CANCELLED]: [],
};

export function isTransitionAllowed(from: RequestStatus, to: RequestStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** Throws 409 Conflict when the transition is not allowed. */
export function assertTransitionAllowed(from: RequestStatus, to: RequestStatus): void {
  if (!isTransitionAllowed(from, to)) {
    throw new ConflictException(`Invalid status transition: a request that is ${from} cannot become ${to}`);
  }
}
