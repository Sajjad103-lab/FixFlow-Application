// Runs before every test file: sets the configuration the tests need, so no .env file is required.
process.env.JWT_SECRET = 'test-secret-used-only-by-jest-tests';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_ROUNDS = '4';
process.env.SEED_ON_STARTUP = 'true';
process.env.LIFECYCLE_TRACE = 'false';
process.env.DATABASE_URL = ''; // Always isolate Jest from the configured PostgreSQL database.
