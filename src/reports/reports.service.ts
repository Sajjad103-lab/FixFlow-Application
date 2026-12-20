import { Inject, Injectable } from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';
import { MAX_ACTIVE_JOBS_PER_TECHNICIAN, isTechnicianWorkloadStatus } from '../requests/request-rules';
import { ServiceRequest } from '../storage/entities/service-request.entity';
import { FixFlowStore } from '../storage/fixflow-store.interface';
import { FIXFLOW_STORE } from '../storage/fixflow-store.token';

export type StatusCounts = Record<RequestStatus, number>;

export interface TechnicianRating {
  technicianId: number;
  fullName: string;
  feedbackCount: number;
  averageRating: number | null;
}

/** Average of whole-number ratings, rounded to two decimals. Uses integer maths first to avoid float surprises. */
export function calculateAverageRating(ratings: number[]): number | null {
  if (ratings.length === 0) {
    return null;
  }
  const sum = ratings.reduce((total, rating) => total + rating, 0);
  return Math.round((sum * 100) / ratings.length) / 100;
}

@Injectable()
export class ReportsService {
  constructor(@Inject(FIXFLOW_STORE) private readonly store: FixFlowStore) {}

  /** Role-specific dashboard. Every number is derived from the stored requests at the moment of the call. */
  async getDashboard(actor: AuthenticatedUser): Promise<Record<string, unknown>> {
    const allRequests = await this.store.findAllRequests();

    if (actor.role === Role.REQUESTER) {
      const own = allRequests.filter((request) => request.requesterId === actor.id);
      return { role: Role.REQUESTER, totalRequests: own.length, countsByStatus: this.countByStatus(own) };
    }

    if (actor.role === Role.TECHNICIAN) {
      const assigned = allRequests.filter((request) => request.assignedTechnicianId === actor.id);
      const activeJobs = assigned.filter((request) => isTechnicianWorkloadStatus(request.status)).length;
      return {
        role: Role.TECHNICIAN,
        totalAssignedRequests: assigned.length,
        countsByStatus: this.countByStatus(assigned),
        currentWorkload: {
          activeJobs,
          capacity: MAX_ACTIVE_JOBS_PER_TECHNICIAN,
          availableSlots: Math.max(0, MAX_ACTIVE_JOBS_PER_TECHNICIAN - activeJobs),
        },
      };
    }

    const categories = await this.store.findAllCategories();
    const technicians = await this.store.findUsersByRole(Role.TECHNICIAN);
    return {
      role: Role.DISPATCHER,
      totalRequests: allRequests.length,
      countsByStatus: this.countByStatus(allRequests),
      countsByCategory: categories
        .sort((a, b) => a.id - b.id)
        .map((category) => ({
          categoryId: category.id,
          categoryName: category.name,
          active: category.active,
          count: allRequests.filter((request) => request.categoryId === category.id).length,
        })),
      technicianWorkload: technicians
        .sort((a, b) => a.id - b.id)
        .map((technician) => {
          const jobs = allRequests.filter((request) => request.assignedTechnicianId === technician.id);
          const activeJobs = jobs.filter((request) => isTechnicianWorkloadStatus(request.status)).length;
          return {
            technicianId: technician.id,
            supportedCategoryIds: technician.supportedCategoryIds,
            fullName: technician.fullName,
            assignedCount: jobs.filter((request) => request.status === RequestStatus.ASSIGNED).length,
            inProgressCount: jobs.filter((request) => request.status === RequestStatus.IN_PROGRESS).length,
            activeJobs,
            capacity: MAX_ACTIVE_JOBS_PER_TECHNICIAN,
            availableSlots: Math.max(0, MAX_ACTIVE_JOBS_PER_TECHNICIAN - activeJobs),
          };
        }),
    };
  }

  /** Dispatcher report: feedback count and average rating (2 decimals, or null) per technician. */
  async getTechnicianRatings(): Promise<TechnicianRating[]> {
    const technicians = await this.store.findUsersByRole(Role.TECHNICIAN);
    const allFeedback = await this.store.findAllFeedback();
    return technicians
      .sort((a, b) => a.id - b.id)
      .map((technician) => {
        const ratings = allFeedback
          .filter((feedback) => feedback.technicianId === technician.id)
          .map((feedback) => feedback.rating);
        return {
          technicianId: technician.id,
          fullName: technician.fullName,
          feedbackCount: ratings.length,
          averageRating: calculateAverageRating(ratings),
        };
      });
  }

  /** Every status appears in the result, with 0 when there are no requests in that status. */
  private countByStatus(requests: ServiceRequest[]): StatusCounts {
    const counts = Object.values(RequestStatus).reduce(
      (result, status) => ({ ...result, [status]: 0 }),
      {} as StatusCounts,
    );
    for (const request of requests) {
      counts[request.status] += 1;
    }
    return counts;
  }
}
