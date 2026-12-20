import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { FIXFLOW_STORE } from '../src/storage/fixflow-store.token';

/** Seeded demo accounts (see src/seed/seed-data.ts). IDs are stable because the seed always starts from 1. */
export const ACCOUNTS = {
  ali: { id: 1, email: 'ali.requester@fixflow.test', password: 'Requester123' },
  sara: { id: 2, email: 'sara.requester@fixflow.test', password: 'Requester123' },
  usman: { id: 3, email: 'usman.tech@fixflow.test', password: 'Technician123' }, // Electrical, Plumbing
  bilal: { id: 4, email: 'bilal.tech@fixflow.test', password: 'Technician123' }, // Plumbing, Furniture
  zainab: { id: 5, email: 'zainab.tech@fixflow.test', password: 'Technician123' }, // IT Support, Electrical
  dina: { id: 6, email: 'dispatcher@fixflow.test', password: 'Dispatcher123' },
};
export const CATEGORY = { electrical: 1, plumbing: 2, itSupport: 3, furniture: 4 };

/** Creates the real application (all modules, middleware, guards, interceptor, pipe) with fresh seed data. */
export async function createTestApp(overrideStore?: new () => unknown): Promise<INestApplication> {
  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (overrideStore) {
    builder = builder.overrideProvider(FIXFLOW_STORE).useClass(overrideStore as new () => never);
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  app.useLogger(false);
  configureApp(app);
  await app.init();
  return app;
}

export function silenceHttpLogs(): jest.SpyInstance {
  return jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
}

export class ApiClient {
  constructor(private readonly app: INestApplication) {}

  get server() {
    return this.app.getHttpServer();
  }

  async login(account: { email: string; password: string }): Promise<string> {
    const response = await request(this.server).post('/api/auth/login').send({ email: account.email, password: account.password }).expect(200);
    return response.body.data.accessToken as string;
  }

  get(path: string, token?: string) {
    return this.withToken(request(this.server).get(path), token);
  }
  post(path: string, token?: string, body?: object) {
    const call = this.withToken(request(this.server).post(path), token);
    return body === undefined ? call : call.send(body);
  }
  patch(path: string, token: string | undefined, body: object) {
    return this.withToken(request(this.server).patch(path), token).send(body);
  }

  private withToken<T extends request.Test>(call: T, token?: string): T {
    return token ? (call.set('Authorization', `Bearer ${token}`) as T) : call;
  }
}

export function validRequestBody(overrides: Record<string, unknown> = {}) {
  return {
    title: 'Ceiling fan makes noise',
    description: 'The ceiling fan in the room makes a loud grinding noise when running.',
    categoryId: CATEGORY.electrical,
    building: 'Academic Block A',
    room: '101',
    priority: 'MEDIUM',
    ...overrides,
  };
}
