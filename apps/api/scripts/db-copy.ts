/**
 * Copia todos os dados do banco atual (DATABASE_URL, só leitura) para o banco
 * novo (NEW_DATABASE_URL), tabela por tabela, na ordem das chaves estrangeiras,
 * mantendo os ids. No fim, compara a contagem de linhas dos dois lados.
 *
 *   npm run db:migrate -w @pf/api -- --target new   # antes: cria as tabelas no novo
 *   npm run db:copy -w @pf/api
 *   npm run db:copy -w @pf/api -- --limpar-destino  # recomeça: apaga só o banco NOVO
 *
 * Na origem só roda SELECT. Não imprime endereços nem senhas.
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { sslFor } from '../src/db/client';

const BATCH = 500;
/** Tabela de controle das migrations: cada banco tem a sua (o db:migrate preenche). */
const SKIP = new Set(['__drizzle_migrations']);

function connect(url: string | undefined, name: string) {
  if (!url) throw new Error(`Falta ${name} no apps/api/.env`);
  // timezone 'Z' nos dois lados: datas passam como UTC, sem conversão
  return mysql.createConnection({
    uri: url,
    ssl: sslFor(url, false),
    timezone: 'Z',
    decimalNumbers: false,
    dateStrings: false,
  });
}

type Conn = Awaited<ReturnType<typeof connect>>;
type Row = Record<string, unknown>;

async function rows<T = Row>(c: Conn, query: string, params: unknown[] = []) {
  return (await c.query(query, params))[0] as T[];
}

/** Tabelas do banco em ordem: quem é referenciado vem antes de quem referencia. */
async function tablesInOrder(c: Conn) {
  const tables = (
    await rows<{ t: string }>(
      c,
      `select table_name t from information_schema.tables
       where table_schema = database() and table_type = 'BASE TABLE'`,
    )
  ).map((r) => r.t);
  const refs = await rows<{ t: string; ref: string }>(
    c,
    `select table_name t, referenced_table_name ref from information_schema.key_column_usage
     where table_schema = database() and referenced_table_name is not null`,
  );
  const deps = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const r of refs) if (r.t !== r.ref) deps.get(r.t)?.add(r.ref);
  const order: string[] = [];
  const visit = (t: string, path: Set<string>) => {
    if (order.includes(t)) return;
    if (path.has(t)) throw new Error(`Chaves em ciclo envolvendo ${t}`);
    path.add(t);
    for (const d of deps.get(t) ?? []) visit(d, path);
    path.delete(t);
    order.push(t);
  };
  for (const t of [...tables].sort()) visit(t, new Set());
  return order;
}

const count = async (c: Conn, table: string) =>
  Number((await rows<{ n: number }>(c, `select count(*) n from \`${table}\``))[0].n);

/** Coluna JSON volta do driver como objeto; para gravar, vira texto de novo. */
const toParam = (v: unknown) =>
  v !== null && typeof v === 'object' && !(v instanceof Date) && !Buffer.isBuffer(v)
    ? JSON.stringify(v)
    : v;

async function copyTable(from: Conn, to: Conn, table: string) {
  const cols = (
    await rows<{ c: string }>(
      to,
      `select column_name c from information_schema.columns
       where table_schema = database() and table_name = ? order by ordinal_position`,
      [table],
    )
  ).map((r) => r.c);
  const hasId = cols.includes('id');
  const list = cols.map((c) => `\`${c}\``).join(', ');
  let copied = 0;
  let lastId = 0;
  for (let offset = 0; ; offset += BATCH) {
    // por id quando existe (rápido e estável); senão, por posição
    const batch = hasId
      ? await rows(
          from,
          `select ${list} from \`${table}\` where id > ? order by id limit ${BATCH}`,
          [lastId],
        )
      : await rows(from, `select ${list} from \`${table}\` limit ${BATCH} offset ${offset}`);
    if (!batch.length) break;
    await to.query(`insert into \`${table}\` (${list}) values ?`, [
      batch.map((r) => cols.map((c) => toParam(r[c]))),
    ]);
    copied += batch.length;
    if (hasId) lastId = Number(batch[batch.length - 1].id);
    if (batch.length < BATCH) break;
  }
  // próximos ids automáticos continuam depois dos copiados
  if (hasId && lastId) await to.query(`alter table \`${table}\` auto_increment = ${lastId + 1}`);
  return copied;
}

async function main() {
  const clear = process.argv.includes('--limpar-destino');
  if (process.env.DATABASE_URL === process.env.NEW_DATABASE_URL)
    throw new Error('DATABASE_URL e NEW_DATABASE_URL são o mesmo banco: nada a copiar.');
  const from = await connect(process.env.DATABASE_URL, 'DATABASE_URL');
  const to = await connect(process.env.NEW_DATABASE_URL, 'NEW_DATABASE_URL');
  try {
    // origem só leitura nesta sessão: qualquer escrita por engano dá erro
    await from.query('set session transaction read only');
    const [fromDb] = await rows<{ d: string }>(from, 'select database() d');
    const [toDb] = await rows<{ d: string }>(to, 'select database() d');
    console.log(`\nOrigem: banco ${fromDb.d} (só leitura)\nDestino: banco ${toDb.d}\n`);

    const order = (await tablesInOrder(to)).filter((t) => !SKIP.has(t));
    const sourceTables = new Set(await tablesInOrder(from));
    const missing = order.filter((t) => !sourceTables.has(t));
    if (missing.length) throw new Error(`Tabelas só no destino: ${missing.join(', ')}`);

    const filled = [];
    for (const t of order) if (await count(to, t)) filled.push(t);
    if (filled.length && !clear)
      throw new Error(
        `O destino já tem dados (${filled.join(', ')}). Para recomeçar, rode com --limpar-destino ` +
          '(apaga só o banco novo).',
      );
    if (filled.length) {
      for (const t of [...order].reverse()) await to.query(`delete from \`${t}\``);
      console.log('Destino limpo.\n');
    }

    for (const t of order) {
      const n = await copyTable(from, to, t);
      console.log(`  ✔ ${t}: ${n}`);
    }

    console.log('\nComparação de linhas (origem → destino):');
    let ok = true;
    for (const t of [...order, ...SKIP]) {
      const [a, b] = [await count(from, t), await count(to, t)];
      const same = a === b || SKIP.has(t);
      ok &&= same;
      console.log(
        `  ${same ? '✔' : '✘'} ${t.padEnd(22)} ${String(a).padStart(6)} → ${String(b).padStart(6)}` +
          (SKIP.has(t) ? '  (controle das migrations, cada banco tem o seu)' : ''),
      );
    }
    console.log(ok ? '\nCópia completa: tudo bate.\n' : '\n✘ Há diferenças: confira acima.\n');
    if (!ok) process.exitCode = 1;
  } finally {
    await from.end();
    await to.end();
  }
}

main().catch((e) => {
  // só o código e a mensagem do erro: sem endereços do banco
  const code = (e as { code?: string }).code;
  console.error(`\n✘ ${code ? `${code}: ` : ''}${e instanceof Error ? e.message : e}\n`);
  process.exitCode = 1;
});
