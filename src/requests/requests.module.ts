import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module';
import { StorageModule } from '../storage/storage.module';
import { UsersModule } from '../users/users.module';
import { FeedbackService } from './feedback.service';
import { RequestAccessService } from './request-access.service';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [StorageModule, UsersModule, CategoriesModule],
  controllers: [RequestsController],
  providers: [RequestsService, FeedbackService, RequestAccessService],
  exports: [RequestsService],
})
export class RequestsModule {}
