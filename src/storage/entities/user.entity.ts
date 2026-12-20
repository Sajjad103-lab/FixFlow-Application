import { Role } from '../../common/enums/role.enum';

export interface User {
  id: number;
  fullName: string;
  email: string; // always stored trimmed and lower-case
  passwordHash: string;
  role: Role;
  supportedCategoryIds: number[]; // only meaningful for technicians
  createdAt: string;
}
export type NewUser = Omit<User, 'id'>;
