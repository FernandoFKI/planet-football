/**
 * Ajudantes para INSERT … ON DUPLICATE KEY UPDATE.
 *
 * Atenção: o `set` do Drizzle usa o nome da PROPRIEDADE (homeScore), não o da
 * coluna (home_score). Chaves desconhecidas são ignoradas em silêncio — por
 * isso estes ajudantes recebem a tabela e só aceitam propriedades dela.
 */
import { getTableColumns, sql, type SQL } from 'drizzle-orm';
import type { MySqlTable } from 'drizzle-orm/mysql-core';

type Key<T extends MySqlTable> = keyof T['_']['columns'] & string;

function columnName<T extends MySqlTable>(table: T, key: Key<T>) {
  const col = getTableColumns(table)[key];
  if (!col) throw new Error(`Coluna desconhecida: ${key}`);
  return col.name;
}

/** Atualiza com o valor novo. */
export function fromValues<T extends MySqlTable>(table: T, keys: Key<T>[]): Record<string, SQL> {
  return Object.fromEntries(keys.map((k) => [k, sql.raw(`VALUES(\`${columnName(table, k)}\`)`)]));
}

/** Atualiza só se o valor novo não for nulo (não apaga o que já existe). */
export function keepIfNull<T extends MySqlTable>(table: T, keys: Key<T>[]): Record<string, SQL> {
  return Object.fromEntries(
    keys.map((k) => {
      const c = columnName(table, k);
      return [k, sql.raw(`COALESCE(VALUES(\`${c}\`), \`${c}\`)`)];
    }),
  );
}
