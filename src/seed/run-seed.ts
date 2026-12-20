import 'reflect-metadata';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { DEMO_PASSWORDS, SEED_DISPATCHER, SEED_REQUESTERS, SEED_TECHNICIANS } from './seed-data';
import { SeedModule } from './seed.module';
import { SeedService } from './seed.service';

/**
 * `npm run seed` - resets the configured store, loads demo data and prints a summary.
 */
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), SeedModule] })
class SeedCommandModule {}

async function runSeed(): Promise<void> {
  process.env.SEED_ON_STARTUP = 'false'; // we seed explicitly below, only once
  const context = await NestFactory.createApplicationContext(SeedCommandModule, { logger: ['error', 'warn'] });
  const summary = await context.get(SeedService).seed();

  console.log('FixFlow seed completed (reproducible, IDs start from 1):');
  console.log(`  users: ${summary.users}, categories: ${summary.categories}, requests: ${summary.requests}, feedback: ${summary.feedback}`);
  console.log('\nDemo accounts:');
  const rows = [
    ...SEED_REQUESTERS.map((user) => ({ role: 'REQUESTER', ...user, password: DEMO_PASSWORDS.requester })),
    ...SEED_TECHNICIANS.map((user) => ({ role: 'TECHNICIAN', ...user, password: DEMO_PASSWORDS.technician })),
    { role: 'DISPATCHER', ...SEED_DISPATCHER, password: DEMO_PASSWORDS.dispatcher },
  ];
  for (const row of rows) {
    console.log(`  ${row.role.padEnd(11)} ${row.email.padEnd(30)} ${row.password}`);
  }
  console.log(
    process.env.DATABASE_URL
      ? '\nDatabase-backed data persists after this process exits.'
      : '\nNote: storage is in memory. Start the server (npm run start:dev) to use this data over HTTP.',
  );
  await context.close();
}

runSeed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
