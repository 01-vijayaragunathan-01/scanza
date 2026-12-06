import { existsSync } from 'node:fs';

// Must run before the app (and config/env.ts) is imported.
// Uses .env.test when present (recommended: point it at a Neon "test" branch), else .env.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.loadEnvFile(existsSync('.env.test') ? '.env.test' : '.env');
