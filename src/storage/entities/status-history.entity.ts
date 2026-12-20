import { RequestStatus } from '../../common/enums/request-status.enum';

/** One audit event. The creation event has oldStatus = null. */
export interface StatusHistoryEntry {
  id: number;
  requestId: number;
  oldStatus: RequestStatus | null;
  newStatus: RequestStatus;
  actorId: number;
  note: string | null;
  createdAt: string;
}
export type NewStatusHistoryEntry = Omit<StatusHistoryEntry, 'id'>;
