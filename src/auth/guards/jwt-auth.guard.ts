import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator';
import { lifecycleTrace } from '../../common/context/lifecycle-trace';
import { RequestWithContext } from '../../common/interfaces/request-with-context.interface';
import { UsersService } from '../../users/users.service';

interface JwtPayload {
  sub: number;
  role: string;
}

/** Global guard: every route needs a valid Bearer token unless it is marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    lifecycleTrace('GUARD        JwtAuthGuard: checking the bearer token');

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const token = this.extractBearerToken(request.headers.authorization);
    if (!token) {
      lifecycleTrace('GUARD        JwtAuthGuard: no token -> 401, request stops here');
      throw new UnauthorizedException('Missing or malformed Authorization header. Use: Bearer <token>');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch (error) {
      const expired = error instanceof Error && error.name === 'TokenExpiredError';
      lifecycleTrace('GUARD        JwtAuthGuard: token invalid or expired -> 401, request stops here');
      throw new UnauthorizedException(expired ? 'Access token has expired' : 'Invalid access token');
    }

    // The account must still exist; the role is read from storage, not trusted from the token alone.
    const user = await this.usersService.findById(Number(payload.sub));
    if (!user) {
      throw new UnauthorizedException('Invalid access token');
    }
    request.user = { id: user.id, role: user.role };
    lifecycleTrace(`GUARD        JwtAuthGuard: token valid, user ${user.id} (${user.role}) attached`);
    return true;
  }

  private extractBearerToken(header: string | undefined): string | null {
    if (!header) {
      return null;
    }
    const [scheme, token, ...rest] = header.trim().split(/\s+/);
    if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
      return null;
    }
    return token;
  }
}
