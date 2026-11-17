/**
 * Cria o banco (se não existir) e aplica as migrations de src/db/migrations.
 * Uso: npm run db:migrate -w @pf/api      (ou db:reset para apagar e recriar tudo)
 */
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { env } from '../config/env';
import { createDb, createPool, sslFor } from './client';

const MIGRATIONS = fileURLToPath(new URL('./migrations', import.meta.url));

function splitUrl(url: string) {
  const u = new URL(url);
  const database = decodeURIComponent(u.pathname.replace(/^\//, ''));
  if (!database)
    throw new Error('DATABASE_URL precisa terminar com o nome do banco, ex.: /planet_football');
  u.pathname = '/';
  return { server: u.toString(), database };
}

async function main() {
  const reset = process.argv.includes('--reset');
  const { server, database } = splitUrl(env.databaseUrl);

  const admin = await mysql.createConnection({ uri: server, ssl: sslFor(env.databaseUrl) });
  try {
    if (reset) {
      await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
      console.log(`✔ banco ${database} apagado`);
    }
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } catch (e) {
    // Bancos hospedados (Clever Cloud, etc.) já entregam o banco criado e não
    // permitem criar/apagar bancos. Nesse caso seguimos com o que já existe.
    const code = (e as { code?: string }).code;
    if (code !== 'ER_DBACCESS_DENIED_ERROR' && code !== 'ER_SPECIFIC_ACCESS_DENIED_ERROR') throw e;
    if (reset) {
      throw new Error(
        'Este servidor não permite apagar o banco. Use db:migrate e db:seed em vez de db:reset.',
      );
    }
    console.log(`ℹ sem permissão para criar bancos; usando o banco ${database} existente`);
  } finally {
    await admin.end();
  }

  const pool = createPool();
  await migrate(createDb(pool), { migrationsFolder: MIGRATIONS });
  await pool.end();
  console.log(`✔ migrations aplicadas em ${database}`);
}

main().catch((e) => {
  console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
