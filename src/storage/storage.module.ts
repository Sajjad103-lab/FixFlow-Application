import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIXFLOW_STORE } from './fixflow-store.token';
import { InMemoryFixFlowStore } from './in-memory-fixflow.store';
import { PostgresFixFlowStore } from './postgres-fixflow.store';

/**
 * Registers the storage implementation under the FIXFLOW_STORE token and exports it.
 * To use another implementation, change `useClass` here (or override the provider in a test).
 */
@Module({
  providers: [
    {
      provide: FIXFLOW_STORE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL')?.trim();
        return databaseUrl ? new PostgresFixFlowStore(databaseUrl) : new InMemoryFixFlowStore();
      },
    },
  ],
  exports: [FIXFLOW_STORE],
})
export class StorageModule {}
