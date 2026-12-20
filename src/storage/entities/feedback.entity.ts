export interface Feedback {
  id: number;
  requestId: number;
  requesterId: number;
  technicianId: number; // the technician who completed the final successful repair
  rating: number;
  comment: string | null;
  createdAt: string;
}
export type NewFeedback = Omit<Feedback, 'id'>;
