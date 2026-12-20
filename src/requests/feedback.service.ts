import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { Feedback } from '../storage/entities/feedback.entity';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';
import { SubmitFeedbackDto } from './dto/submit-feedback.dto';
import { RequestAccessService } from './request-access.service';

@Injectable()
export class FeedbackService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
    private readonly accessService: RequestAccessService,
  ) {}

  /**
   * One feedback per CLOSED request, from its owner. The feedback is attributed to the technician who
   * completed the final successful repair (resolvedByTechnicianId is overwritten by every new resolve
   * and cleared on reopen, so after a reopen + reassignment it always points to the latest technician).
   */
  submitFeedback(actor: AuthenticatedUser, requestId: number, dto: SubmitFeedbackDto): Promise<Feedback> {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(requestId);
      if (!request) {
        throw new NotFoundException(`Request ${requestId} was not found`);
      }
      this.accessService.assertIsOwner(actor, request, 'submit feedback for it');
      if (request.status !== RequestStatus.CLOSED) {
        throw new ConflictException(`Feedback is only accepted for CLOSED requests (this request is ${request.status})`);
      }
      if (await this.store.findFeedbackByRequestId(requestId)) {
        throw new ConflictException('Feedback has already been submitted for this request');
      }
      if (request.resolvedByTechnicianId === null) {
        throw new ConflictException('This request has no completing technician to attribute feedback to');
      }

      return this.store.insertFeedback({
        requestId,
        requesterId: actor.id,
        technicianId: request.resolvedByTechnicianId,
        rating: dto.rating,
        comment: dto.comment ?? null,
        createdAt: new Date().toISOString(),
      });
    });
  }
}
