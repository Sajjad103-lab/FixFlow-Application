import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module';
import { StorageModule } from '../storage/storage.module';
import { UsersModule } from '../users/users.module';
import { SeedService } from './seed.service';

@Module({
  imports: [StorageModule, UsersModule, CategoriesModule],
  providers: [SeedService],
  exports: [SeedService],
})
export class SeedModule {}
