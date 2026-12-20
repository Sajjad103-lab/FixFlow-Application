import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { lifecycleTrace } from '../context/lifecycle-trace';
import { RequestWithContext } from '../interfaces/request-with-context.interface';

/** True when the value already looks like { success, data, requestId }, so it must not be wrapped again. */
function isAlreadyWrapped(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Record<string, unknown>).success === true &&
    'data' in value &&
    'requestId' in value
  );
}

/**
 * Wraps every SUCCESSFUL JSON result as { success: true, data, requestId }.
 * The HTTP status code is not touched (201 stays 201). Errors are re-thrown unchanged,
 * so Nest's normal exception responses are returned and are never wrapped.
 */
@Injectable()
export class ResponseWrapperInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    lifecycleTrace('INTERCEPTOR  ResponseWrapperInterceptor: entry (before pipes and controller)');
    const request = context.switchToHttp().getRequest<RequestWithContext>();

    return next.handle().pipe(
      tap({
        error: () =>
          lifecycleTrace('INTERCEPTOR  ResponseWrapperInterceptor: error path - error passes through, not wrapped'),
      }),
      map((data: unknown) => {
        lifecycleTrace('INTERCEPTOR  ResponseWrapperInterceptor: return path - wrapping result');
        if (isAlreadyWrapped(data)) {
          return data;
        }
        return { success: true, data: data === undefined ? null : data, requestId: request.requestId };
      }),
    );
  }
}
