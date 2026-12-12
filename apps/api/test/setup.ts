import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Must run before the app (and config/env.ts) is imported.
// Uses .env.test when present (recommended: point it at a Neon "test" branch), else .env.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
// Uploaded test images go to the OS temp folder, never to apps/api/uploads.
process.env.UPLOAD_DIR = join(tmpdir(), 'scanzaa-test-uploads');
process.loadEnvFile(existsSync('.env.test') ? '.env.test' : '.env');
