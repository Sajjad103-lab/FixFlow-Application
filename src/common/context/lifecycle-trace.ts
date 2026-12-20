import { Logger } from '@nestjs/common';
import { getRequestContext, RequestContextData } from './request-context';

const logger = new Logger('Lifecycle');

/** The one route that is instrumented for the lifecycle evidence. */
export const TRACED_METHOD = 'POST';
export const TRACED_PATH = '/api/requests';

export function isTracedRoute(method: string, path: string, traceEnabled: boolean): boolean {
  const cleanPath = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  return traceEnabled && method === TRACED_METHOD && cleanPath === TRACED_PATH;
}

/** Writes one numbered lifecycle line, but only for the instrumented route. */
export function lifecycleTrace(step: string, context: RequestContextData | undefined = getRequestContext()): void {
  if (!context || !context.traced) {
    return;
  }
  context.stepCounter += 1;
  logger.log(`[${context.requestId}] #${context.stepCounter} ${step}`);
}
