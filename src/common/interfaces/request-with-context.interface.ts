import { Request } from 'express';
import { AuthenticatedUser } from './authenticated-user.interface';

/** Express request after the middleware (requestId) and the JWT guard (user) have run. */
export interface RequestWithContext extends Request {
  requestId: string;
  user?: AuthenticatedUser;
}
