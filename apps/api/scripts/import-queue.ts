/**
 * Fila de importação: importa as competições do catálogo na ordem recomendada,
 * dividindo a cota do dia entre elas. Para antes de passar do orçamento e, no
 * dia seguinte, o mesmo comando continua de onde parou (o que já veio está no
 * cache e no banco; as completas são puladas sem gastar chamada).
 *
 *   npm run import:queue -w @pf/api -- --budget 95
 *   npm run import:queue -w @pf/api -- --budget 95 --only serie-b,champions-league
 *   npm run import:queue -w @pf/api -- --plan          # só mostra a ordem e o custo
 *
 * Opções:
 *   --budget N     chamadas no máximo nesta execução (padrão 95: sobra margem dos 100/dia)
 *   --season 2024  temporada
 *   --only a,b     só estas (slugs do catálogo)
 *   --all          inclui as da etapa "Mundo" (La Liga, Serie A, Bundesliga, Ligue 1, Libertadores)
 *   --plan         não chama a API: lista a ordem, o custo estimado e o que falta
 */
import { join } from 'node:path';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import { estimateCalls, importProgress, importSeason } from '../src/ingestion/seasonImport';
import { queueEntries } from '../src/ingestion/importQueue';
import { apiFootballId } from '../src/integrations/catalog/leagueCatalog';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';
import { prefetchMedia } from '../src/services/mediaPrefetch';

function arg(name: string, fallback: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1]
    : fallback;
}

async function main() {
  const season = arg('season', '2024');
  const budget = Number(arg('budget', '95'));
  // "--budget 9O" (letra O) viraria NaN, e `calls >= NaN` nunca para: sem orçamento nenhum
  if (!Number.isInteger(budget) || budget < 0)
    throw new Error('--budget precisa ser um número inteiro (ex.: --budget 95).');
  const only = arg('only', '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const entries = queueEntries({ all: process.argv.includes('--all'), only });
  const plan = process.argv.includes('--plan');
  if (!env.databaseUrl) throw new Error('Falta DATABASE_URL no apps/api/.env');
  const db = getDb();

  console.log(
    `\nFila de importação, temporada ${season}${plan ? ' (só o plano)' : `, até ${budget} chamadas`}\n`,
  );
  const todo = [];
  for (const e of entries) {
    const id = apiFootballId(e.entry.slug);
    if (!id) {
      console.log(
        `  ? ${e.entry.name}: sem ID. Rode: npm run leagues:discover -w @pf/api -- --comp ${e.entry.slug}`,
      );
      continue;
    }
    const p = await importProgress(db, id, season, e.entry.details);
    const cost = estimateCalls({ details: e.entry.details, standings: e.standings });
    if (p.complete) {
      console.log(`  ✔ ${e.entry.name}: completa (${p.withDetails} com detalhes)`);
      continue;
    }
    console.log(
      `  · ${e.entry.name} (liga ${id}): ~${cost} chamadas sem cache${p.imported ? `, ${p.withDetails} de ${Math.min(e.entry.details, p.finished)} com detalhes` : ''}`,
    );
    todo.push({ ...e, id });
  }
  if (plan || !todo.length) return;

  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('Falta API_FOOTBALL_KEY no apps/api/.env');
  const cacheDir = join(process.cwd(), 'replays', 'raw', 'cache');
  // um cliente só: o orçamento vale para a fila inteira
  const client = new ApiFootballClient({
    key,
    cacheDir,
    preferCache: true,
    maxCalls: budget,
    log: console.log,
  });
  for (const e of todo) {
    console.log(`\n── ${e.entry.name} ──`);
    const r = await importSeason(db, client, {
      league: e.id,
      season,
      details: e.entry.details,
      noBatchFlag: join(cacheDir, '.sem-lote'),
      log: console.log,
    });
    if (r.unknownRounds.length)
      console.log(`  Rodadas desconhecidas: ${r.unknownRounds.join('; ')}`);
    if (r.stoppedBy) {
      console.log(
        `\n■ Parou em ${e.entry.name} (${r.stoppedBy === 'budget' ? 'orçamento' : 'cota do dia'}), ${client.calls} chamadas usadas. Rode o mesmo comando amanhã.`,
      );
      break;
    }
  }
  console.log('\n  Baixando escudos e logos…');
  await prefetchMedia(db);
  console.log(
    `\n  Chamadas usadas: ${client.calls}, restantes hoje: ${client.remainingToday ?? '?'}\n`,
  );
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
