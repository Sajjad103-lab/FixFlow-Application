import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { ServiceRequest } from '../storage/entities/service-request.entity';

/**
 * The dedicated authorization component for record ownership.
 * A valid role is not enough: a requester may only touch their own requests and a technician only assigned ones.
 * All failures are 403 Forbidden, checked before any state-specific (409) rule is evaluated.
 */
@Injectable()
export class RequestAccessService {
  /** Used for list scoping and for the details endpoint. */
  canView(actor: AuthenticatedUser, request: ServiceRequest): boolean {
    switch (actor.role) {
      case Role.DISPATCHER:
        return true;
      case Role.REQUESTER:
        return request.requesterId === actor.id;
      case Role.TECHNICIAN:
        return request.assignedTechnicianId === actor.id;
      default:
        return false;
    }
  }

  assertCanView(actor: AuthenticatedUser, request: ServiceRequest): void {
    if (!this.canView(actor, request)) {
      throw new ForbiddenException('You do not have access to this request');
    }
  }

  assertIsOwner(actor: AuthenticatedUser, request: ServiceRequest, action: string): void {
    if (actor.role !== Role.REQUESTER || request.requesterId !== actor.id) {
      throw new ForbiddenException(`Only the requester who owns this request can ${action}`);
    }
  }

  assertIsAssignedTechnician(actor: AuthenticatedUser, request: ServiceRequest, action: string): void {
    if (actor.role !== Role.TECHNICIAN || request.assignedTechnicianId !== actor.id) {
      throw new ForbiddenException(`Only the technician assigned to this request can ${action}`);
    }
  }
}
