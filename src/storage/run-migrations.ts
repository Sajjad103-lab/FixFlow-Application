import 'dotenv/config';
import { Pool } from 'pg';
import { runMigrations } from './migration-runner';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL must be set before running database migrations');
  }

  const pool = new Pool({ connectionString });
  try {
    await runMigrations(pool);
    console.log('Database migrations are up to date.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Database migration failed:', error);
  process.exitCode = 1;
});
