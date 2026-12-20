import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { ResponseWrapperInterceptor } from './common/interceptors/response-wrapper.interceptor';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { ReportsModule } from './reports/reports.module';
import { RequestsModule } from './requests/requests.module';
import { SeedModule } from './seed/seed.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }), // loads .env into ConfigService
    StorageModule,
    UsersModule,
    AuthModule,
    CategoriesModule,
    RequestsModule,
    ReportsModule,
    SeedModule,
  ],
  providers: [
    // Global interceptor: wraps successful responses as { success, data, requestId }.
    { provide: APP_INTERCEPTOR, useClass: ResponseWrapperInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Global middleware for every route, including requests that are later rejected.
    consumer.apply(RequestIdMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
