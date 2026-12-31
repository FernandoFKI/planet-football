/**
 * Importa a artilharia e as assistências oficiais de uma temporada.
 *
 *   npm run import:leaders -w @pf/api -- --league 71 --season 2024
 *
 * Custo: 2 chamadas da API (topscorers + topassists), mais 1 ou 2 por jogador
 * com dado inconsistente na lista (ficha em /players e, se preciso, /transfers);
 * rodar de novo usa as respostas salvas em replays/raw/cache. --refresh chama a API outra vez.
 * Baixa também as fotos desses jogadores (media:prefetch). O import:season já faz
 * tudo isso no fim.
 */
import { join } from 'node:path';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import { importLeaders } from '../src/ingestion/leaders';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';
import { prefetchMedia } from '../src/services/mediaPrefetch';

function arg(name: string, fallback: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')
    ? process.argv[i + 1]
    : fallback;
}

async function main() {
  const league = arg('league', '71');
  const season = arg('season', '2024');
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('Falta API_FOOTBALL_KEY no apps/api/.env');
  if (!env.databaseUrl) throw new Error('Falta DATABASE_URL no apps/api/.env');

  const client = new ApiFootballClient({
    key,
    cacheDir: join(process.cwd(), 'replays', 'raw', 'cache'),
    preferCache: !process.argv.includes('--refresh'),
    log: (m) => console.log(m),
  });
  console.log(`\nLíderes da liga ${league}, temporada ${season}\n`);
  const db = getDb();
  await importLeaders(db, client, league, season);
  // Fotos dos líderes (e escudos que faltarem) para o cache local: CDN pública, sem cota.
  console.log('\n  Baixando fotos dos jogadores da lista…');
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
