import { AsyncLocalStorage } from 'async_hooks';

/**
 * Per-request data. AsyncLocalStorage gives every HTTP request its own copy,
 * so nothing request-specific is ever kept in a singleton service field.
 */
export interface RequestContextData {
  requestId: string;
  /** true only for the instrumented route when LIFECYCLE_TRACE=true */
  traced: boolean;
  stepCounter: number;
}

const storage = new AsyncLocalStorage<RequestContextData>();

export function runWithRequestContext<T>(data: RequestContextData, callback: () => T): T {
  return storage.run(data, callback);
}

export function getRequestContext(): RequestContextData | undefined {
  return storage.getStore();
}
