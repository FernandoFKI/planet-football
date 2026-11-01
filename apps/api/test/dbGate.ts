import { env } from '../src/config/env';

/**
 * Testes que gravam no banco só rodam com DATABASE_URL e sem SKIP_DB_TESTS=1.
 * `npm run test:unit` define SKIP_DB_TESTS (via vitest.config.ts, modo "unit"),
 * para nunca tocar no banco real configurado no .env.
 */
export const dbTestsEnabled = !!env.databaseUrl && process.env.SKIP_DB_TESTS !== '1';
