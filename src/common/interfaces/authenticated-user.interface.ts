import { Role } from '../enums/role.enum';

/** The identity of the caller. It is always taken from the verified JWT, never from the request body. */
export interface AuthenticatedUser {
  id: number;
  role: Role;
}
