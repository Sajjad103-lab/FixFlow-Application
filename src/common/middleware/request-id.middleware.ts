import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { NextFunction, Response } from 'express';
import { isTracedRoute, lifecycleTrace } from '../context/lifecycle-trace';
import { RequestContextData, runWithRequestContext } from '../context/request-context';
import { RequestWithContext } from '../interfaces/request-with-context.interface';

/**
 * Runs first for every request (global middleware):
 *  1. creates a request ID, attaches it to the request and returns it in the X-Request-Id header;
 *  2. logs method, path, final status code and duration when the response finishes.
 * Because the log line is written on the "finish" event, rejected requests (401, 400, 404 ...) are logged too,
 * even when they never reach the interceptor. Passwords, tokens and the Authorization header are never logged.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly configService: ConfigService) {}

  use(request: RequestWithContext, response: Response, next: NextFunction): void {
    const requestId = randomUUID();
    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);

    const pathWithoutQuery = request.originalUrl.split('?')[0];
    const traceEnabled = this.configService.get<string>('LIFECYCLE_TRACE') === 'true';
    const context: RequestContextData = {
      requestId,
      traced: isTracedRoute(request.method, pathWithoutQuery, traceEnabled),
      stepCounter: 0,
    };

    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      lifecycleTrace(`MIDDLEWARE   response finished with status ${response.statusCode}`, context);
      this.logger.log(
        `${request.method} ${pathWithoutQuery} ${response.statusCode} ${durationMs.toFixed(1)}ms requestId=${requestId}`,
      );
    });

    lifecycleTrace('MIDDLEWARE   RequestIdMiddleware: request ID created, X-Request-Id header set', context);
    runWithRequestContext(context, () => next());
  }
}
