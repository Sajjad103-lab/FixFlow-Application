import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'events';
import { RequestIdMiddleware } from './request-id.middleware';

describe('RequestIdMiddleware', () => {
  const configService = { get: () => 'false' } as unknown as ConfigService;

  function createResponse() {
    const response = new EventEmitter() as EventEmitter & { statusCode: number; headers: Record<string, string>; setHeader: (n: string, v: string) => void };
    response.statusCode = 200;
    response.headers = {};
    response.setHeader = (name, value) => { response.headers[name] = value; };
    return response;
  }

  it('creates a request ID, attaches it to the request and returns it in X-Request-Id', () => {
    const middleware = new RequestIdMiddleware(configService);
    const request: any = { method: 'GET', originalUrl: '/api/requests', headers: {} };
    const response = createResponse();
    const next = jest.fn();

    middleware.use(request, response as any, next);

    expect(request.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['X-Request-Id']).toBe(request.requestId);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('logs method, path (without query string), final status and duration when the response finishes - and no secrets', () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const middleware = new RequestIdMiddleware(configService);
    const request: any = {
      method: 'POST',
      originalUrl: '/api/requests?search=secret-search',
      headers: { authorization: 'Bearer very.secret.token' },
      body: { password: 'Secret123' },
    };
    const response = createResponse();

    middleware.use(request, response as any, jest.fn());
    response.statusCode = 401;
    response.emit('finish');

    const lines = logSpy.mock.calls.map((call) => String(call[0]));
    const httpLine = lines.find((line) => line.startsWith('POST /api/requests'));
    expect(httpLine).toMatch(/^POST \/api\/requests 401 [\d.]+ms requestId=/);
    expect(lines.join('\n')).not.toMatch(/secret|Bearer|Secret123/i);
    logSpy.mockRestore();
  });
});
