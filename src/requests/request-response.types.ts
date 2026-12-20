import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';

/** What the API returns for a request (internal fields such as resolvedByTechnicianId are not exposed). */
export interface RequestResponse {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  building: string;
  room: string;
  priority: Priority;
  status: RequestStatus;
  requesterId: number;
  assignedTechnicianId: number | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryResponse {
  id: number;
  oldStatus: RequestStatus | null;
  newStatus: RequestStatus;
  actorId: number;
  note: string | null;
  createdAt: string;
}

export interface RequestDetailsResponse extends RequestResponse {
  assignment: { technicianId: number; technicianName: string } | null;
  history: HistoryResponse[];
  feedback: { rating: number; comment: string | null; createdAt: string } | null;
}

export interface PaginatedRequests {
  items: RequestResponse[];
  pagination: { page: number; limit: number; totalItems: number; totalPages: number };
}
