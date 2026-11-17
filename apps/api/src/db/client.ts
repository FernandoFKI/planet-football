import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { env } from '../config/env';
import * as schema from './schema';

/**
 * TLS do banco: ligado com DATABASE_SSL=true ou quando o servidor é do TiDB Cloud,
 * que recusa conexões sem criptografia. Usa os certificados que o Node já conhece
 * (sem arquivo de CA) e confere o certificado do servidor.
 */
export function sslFor(url: string, forced = env.databaseSsl) {
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    // URL inválida: o próprio driver vai reclamar com uma mensagem melhor
  }
  return forced || host.endsWith('.tidbcloud.com')
    ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
    : undefined;
}

export function createPool(url = env.databaseUrl) {
  if (!url) throw new Error('DATABASE_URL não definido. Veja apps/api/.env.example.');
  // timezone 'Z': o driver lê e grava DATETIME como UTC (ARCHITECTURE.md §2, princípio 7)
  return mysql.createPool({
    uri: url,
    ssl: sslFor(url),
    timezone: 'Z',
    connectionLimit: env.dbPoolSize,
    decimalNumbers: false,
  });
}

export function createDb(pool = createPool()) {
  return drizzle(pool, { schema, mode: 'default' });
}

export type Db = ReturnType<typeof createDb>;

let shared: { db: Db; pool: mysql.Pool } | null = null;

/** Conexão única usada pela aplicação. */
export function getDb(): Db {
  if (!shared) {
    const pool = createPool();
    shared = { pool, db: createDb(pool) };
  }
  return shared.db;
}

export async function closeDb() {
  if (shared) await shared.pool.end();
  shared = null;
}
