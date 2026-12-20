import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lifecycleTrace } from '../../common/context/lifecycle-trace';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { RequestWithContext } from '../../common/interfaces/request-with-context.interface';

/** Global guard (runs after JwtAuthGuard): checks the @Roles(...) list of the route. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    lifecycleTrace('GUARD        RolesGuard: checking the @Roles() list');
    const allowedRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowedRoles || allowedRoles.length === 0) {
      return true; // any authenticated user may use this route
    }

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    if (!request.user || !allowedRoles.includes(request.user.role)) {
      lifecycleTrace('GUARD        RolesGuard: role not allowed -> 403, request stops here');
      throw new ForbiddenException(`This operation requires one of these roles: ${allowedRoles.join(', ')}`);
    }
    return true;
  }
}
