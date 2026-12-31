/**
 * Importa uma temporada inteira da API-Football para o banco.
 *
 *   npm run import:season -w @pf/api -- --season 2024
 *   npm run import:season -w @pf/api -- --comp championship --season 2024 --budget 90
 *
 * Opções:
 *   --league 71      competição pelo ID da API-Football (71 Brasileirão, 39 Premier League,
 *                    140 La Liga, 135 Serie A, 78 Bundesliga, 61 Ligue 1, 13 Libertadores, 2 Champions)
 *   --comp <slug>    competição pelo catálogo (ex.: serie-b, championship, mls, paulistao);
 *                    o ID vem de data/league-ids.json (sem ele: npm run leagues:discover)
 *   --season 2024    temporada (o plano gratuito libera 2022 a 2024)
 *   --details 40     quantas partidas encerradas (as mais recentes) ficam com eventos,
 *                    estatísticas e escalações. Plano gratuito: 1 chamada por partida.
 *                    "all" para todas. Padrão: o do catálogo (40 nas principais).
 *   --budget 90      no máximo N chamadas nesta execução; para antes e continua amanhã
 *   --refresh        ignora as respostas já salvas e chama a API de novo
 *
 * Custo: ver estimateCalls em src/ingestion/seasonImport.ts e a tabela do README.
 * Tudo fica em cache: repetir custa 0 e continua de onde parou.
 */
import { join } from 'node:path';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import { importSeason } from '../src/ingestion/seasonImport';
import { apiFootballId, catalogEntry } from '../src/integrations/catalog/leagueCatalog';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';
import { prefetchMedia } from '../src/services/mediaPrefetch';

function arg(name: string, fallback: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1]
    : fallback;
}

async function main() {
  const slug = arg('comp', '');
  const entry = slug ? catalogEntry(slug) : null;
  if (slug && !entry)
    throw new Error(`Competição "${slug}" não está no catálogo (leagueCatalog.ts).`);
  const league = entry ? apiFootballId(entry.slug) : arg('league', '71');
  if (!league)
    throw new Error(
      `Falta o ID de "${slug}" na API-Football. Rode: npm run leagues:discover -w @pf/api -- --comp ${slug}`,
    );
  const season = arg('season', '2024');
  const detailsArg = arg('details', String(entry?.details ?? 40));
  const budgetArg = arg('budget', '');
  const budget = budgetArg ? Number(budgetArg) : undefined;
  if (budget !== undefined && !(budget >= 0)) throw new Error('--budget precisa ser um número.');
  if (detailsArg !== 'all' && !(Number.isInteger(Number(detailsArg)) && Number(detailsArg) >= 0))
    throw new Error('--details precisa ser um número inteiro ou "all".');

  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('Falta API_FOOTBALL_KEY no apps/api/.env');
  if (!env.databaseUrl) throw new Error('Falta DATABASE_URL no apps/api/.env');

  const log = (m: string) => console.log(m);
  const cacheDir = join(process.cwd(), 'replays', 'raw', 'cache');
  const client = new ApiFootballClient({
    key,
    cacheDir,
    preferCache: !process.argv.includes('--refresh'),
    log,
    maxCalls: budget,
  });
  const db = getDb();
  console.log(
    `\nImportando liga ${league}${entry ? ` (${entry.name})` : ''}, temporada ${season}\n`,
  );

  const r = await importSeason(db, client, {
    league,
    season,
    details: detailsArg === 'all' ? 'all' : Number(detailsArg),
    noBatchFlag: join(cacheDir, '.sem-lote'),
    log,
  });

  // Escudos e logos para o cache local: não gastam cota da API (CDN pública).
  console.log('\n  Baixando escudos e logos…');
  await prefetchMedia(db);

  const stop =
    r.stoppedBy === 'budget'
      ? `PAROU NO ORÇAMENTO (${budget} chamadas). Rode o mesmo comando amanhã: continua daqui.`
      : r.stoppedBy === 'daily'
        ? 'PAROU: a cota do dia acabou. Rode o mesmo comando amanhã: continua daqui.'
        : 'IMPORTAÇÃO CONCLUÍDA';
  console.log(`
──────────── ${stop} ────────────
Clubes:                 ${r.clubs}
Partidas na temporada:  ${r.matches}
Com detalhes agora:     ${r.snapshots}
Ainda sem detalhes:     ${r.pendingDetails}
Chamadas usadas:        ${client.calls}
Restantes hoje:         ${client.remainingToday ?? '?'}
Estádio da temporada:   ${r.homeChanges.length ? r.homeChanges.join('; ') : 'sem mudança'}
Grupos:                 ${r.groupsLine}
Rodadas desconhecidas:  ${r.unknownRounds.length ? `${r.unknownRounds.join('; ')} (acrescente em src/domain/rounds.ts)` : 'nenhuma'}
Cidades não resolvidas: ${r.unmatched.length ? r.unmatched.join('; ') : 'nenhuma'}
Avisos:                 ${r.warnings.length ? r.warnings.slice(0, 10).join('\n                        ') : 'nenhum'}
──────────────────────────────────────────────
`);
  if (r.stoppedBy) process.exitCode = 2;
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
