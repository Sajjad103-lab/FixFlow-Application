import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { ResponseWrapperInterceptor } from './response-wrapper.interceptor';

describe('ResponseWrapperInterceptor', () => {
  const interceptor = new ResponseWrapperInterceptor();
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ requestId: 'req-123' }) }),
  } as unknown as ExecutionContext;
  const handlerReturning = (value: unknown): CallHandler => ({ handle: () => of(value) });

  it('wraps a successful result as { success, data, requestId }', async () => {
    const result = await lastValueFrom(interceptor.intercept(context, handlerReturning({ id: 1 })));
    expect(result).toEqual({ success: true, data: { id: 1 }, requestId: 'req-123' });
  });

  it('wraps an array result and a missing result (null)', async () => {
    expect(await lastValueFrom(interceptor.intercept(context, handlerReturning([1, 2])))).toEqual({
      success: true, data: [1, 2], requestId: 'req-123',
    });
    expect(await lastValueFrom(interceptor.intercept(context, handlerReturning(undefined)))).toEqual({
      success: true, data: null, requestId: 'req-123',
    });
  });

  it('does not wrap a response twice', async () => {
    const alreadyWrapped = { success: true, data: { id: 1 }, requestId: 'req-123' };
    const result = await lastValueFrom(interceptor.intercept(context, handlerReturning(alreadyWrapped)));
    expect(result).toBe(alreadyWrapped);
  });

  it('lets errors pass through unchanged (they are never turned into a success)', async () => {
    const failure = new Error('handler failed');
    const handler: CallHandler = { handle: () => throwError(() => failure) };
    await expect(lastValueFrom(interceptor.intercept(context, handler))).rejects.toBe(failure);
  });
});
