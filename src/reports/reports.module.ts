import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { DashboardController } from './dashboard.controller';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [StorageModule],
  controllers: [DashboardController, ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
