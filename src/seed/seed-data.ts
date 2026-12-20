import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';

/** Demo passwords (documented in the README; they are demonstration values only). */
export const DEMO_PASSWORDS = {
  requester: 'Requester123',
  technician: 'Technician123',
  dispatcher: 'Dispatcher123',
};

export const SEED_CATEGORIES = [
  { name: 'Electrical', description: 'Lights, sockets, wiring, fans and other electrical faults.' },
  { name: 'Plumbing', description: 'Leaking pipes, blocked drains, taps, toilets and water supply.' },
  { name: 'IT Support', description: 'Projectors, computers, network and Wi-Fi problems.' },
  { name: 'Furniture', description: 'Broken chairs, desks, boards, doors and cupboards.' },
];

export const SEED_REQUESTERS = [
  { fullName: 'Ali Raza', email: 'ali.requester@fixflow.test' },
  { fullName: 'Sara Khan', email: 'sara.requester@fixflow.test' },
];

/** supportedCategoryNames are resolved to category IDs while seeding. */
export const SEED_TECHNICIANS = [
  { fullName: 'Usman Tariq', email: 'usman.tech@fixflow.test', supportedCategoryNames: ['Electrical', 'Plumbing'] },
  { fullName: 'Bilal Ahmed', email: 'bilal.tech@fixflow.test', supportedCategoryNames: ['Plumbing', 'Furniture'] },
  { fullName: 'Zainab Malik', email: 'zainab.tech@fixflow.test', supportedCategoryNames: ['IT Support', 'Electrical'] },
];

export const SEED_DISPATCHER = { fullName: 'Dina Dispatcher', email: 'dispatcher@fixflow.test' };

export interface SeedRequestDefinition {
  title: string;
  description: string;
  categoryName: string;
  building: string;
  room: string;
  priority: Priority;
  requesterEmail: string;
  finalStatus: RequestStatus;
  technicianEmail?: string; // required for ASSIGNED, IN_PROGRESS, RESOLVED and CLOSED
  feedbackRating?: number;
}

export const SEED_REQUESTS: SeedRequestDefinition[] = [
  {
    title: 'Projector not turning on in lecture hall',
    description: 'The ceiling projector in the lecture hall shows no power light and does not start at all.',
    categoryName: 'IT Support', building: 'Academic Block A', room: '204', priority: Priority.HIGH,
    requesterEmail: 'ali.requester@fixflow.test', finalStatus: RequestStatus.OPEN,
  },
  {
    title: 'Leaking pipe in washroom',
    description: 'Water is leaking from the pipe under the washbasin and the floor stays wet all day.',
    categoryName: 'Plumbing', building: 'Hostel Block 2', room: 'Washroom 1', priority: Priority.HIGH,
    requesterEmail: 'ali.requester@fixflow.test', finalStatus: RequestStatus.ASSIGNED,
    technicianEmail: 'usman.tech@fixflow.test',
  },
  {
    title: 'Broken chair in computer lab',
    description: 'Two chairs in the computer lab have broken legs and are unsafe to sit on.',
    categoryName: 'Furniture', building: 'Computer Science Block', room: 'Lab 3', priority: Priority.LOW,
    requesterEmail: 'ali.requester@fixflow.test', finalStatus: RequestStatus.OPEN,
  },
  {
    title: 'Water cooler leaking near cafeteria',
    description: 'The water cooler near the cafeteria entrance leaks from the bottom tray every morning.',
    categoryName: 'Plumbing', building: 'Cafeteria', room: 'Entrance hall', priority: Priority.MEDIUM,
    requesterEmail: 'ali.requester@fixflow.test', finalStatus: RequestStatus.RESOLVED,
    technicianEmail: 'bilal.tech@fixflow.test',
  },
  {
    title: 'Flickering lights in library hall',
    description: 'The tube lights in the main library hall flicker continuously and give students headaches.',
    categoryName: 'Electrical', building: 'Library', room: 'Main hall', priority: Priority.MEDIUM,
    requesterEmail: 'sara.requester@fixflow.test', finalStatus: RequestStatus.IN_PROGRESS,
    technicianEmail: 'usman.tech@fixflow.test',
  },
  {
    title: 'Wi-Fi access point down in CS block',
    description: 'There has been no Wi-Fi on the second floor of the CS block since Monday morning.',
    categoryName: 'IT Support', building: 'Computer Science Block', room: 'Second floor', priority: Priority.HIGH,
    requesterEmail: 'sara.requester@fixflow.test', finalStatus: RequestStatus.OPEN,
  },
  {
    title: 'Power socket sparking in seminar room',
    description: 'The wall socket next to the whiteboard sparks whenever a laptop charger is plugged in.',
    categoryName: 'Electrical', building: 'Academic Block B', room: 'Seminar room 1', priority: Priority.HIGH,
    requesterEmail: 'sara.requester@fixflow.test', finalStatus: RequestStatus.CLOSED,
    technicianEmail: 'usman.tech@fixflow.test', feedbackRating: 4,
  },
  {
    title: 'Desk drawer lock jammed',
    description: 'The lock on the faculty desk drawer is jammed and the key no longer turns.',
    categoryName: 'Furniture', building: 'Faculty Block', room: 'Office 12', priority: Priority.LOW,
    requesterEmail: 'sara.requester@fixflow.test', finalStatus: RequestStatus.CANCELLED,
  },
];
