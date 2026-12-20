import { Priority } from '../../common/enums/priority.enum';
import { RequestStatus } from '../../common/enums/request-status.enum';

export interface ServiceRequest {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  building: string;
  room: string;
  priority: Priority;
  status: RequestStatus;
  requesterId: number;
  assignedTechnicianId: number | null; // the current assignment (cleared on reopen)
  resolutionNote: string | null;
  resolvedByTechnicianId: number | null; // technician who completed the latest repair (used for feedback attribution)
  createdAt: string;
  updatedAt: string;
}
export type NewServiceRequest = Omit<ServiceRequest, 'id'>;
