import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { RequestWithContext } from '../interfaces/request-with-context.interface';

/** Injects the authenticated user (set by JwtAuthGuard) into a controller parameter. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    return request.user as AuthenticatedUser;
  },
);
