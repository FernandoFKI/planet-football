/**
 * Põe os dados DE TESTE da etapa "Mundo" (liga com as regras da Bundesliga e copa
 * com as regras da Libertadores) e da fase 2 (Champions, MLS, Paulistão, Copa do
 * Brasil e Série C), clubes "Clube Teste …", num banco LOCAL, para o
 * e2e e as capturas de tela. Recusa qualquer banco que não seja localhost.
 *
 *   npm run e2e:seed-world -w @pf/api
 */
import { env } from '../../src/config/env';
import { closeDb, getDb } from '../../src/db/client';
import { mundo2Fixtures } from './mundo2Fixtures';
import { worldFixtures } from './worldFixtures';
import { writeMundo2, writeWorld } from './writeWorld';

async function main() {
  const host = env.databaseUrl ? new URL(env.databaseUrl).hostname : '';
  if (!['localhost', '127.0.0.1', '::1'].includes(host))
    throw new Error('Só roda em banco local (DATABASE_URL em localhost): são dados de teste.');
  const { leagueId, cupId } = await writeWorld(getDb(), 'api-football', worldFixtures('e2e'));
  console.log(`✔ dados de teste: liga #${leagueId}, copa #${cupId}`);
  // fase 2: Champions e Copa do Brasil pelos IDs do catálogo; as outras pelo nome
  const ids = await writeMundo2(
    getDb(),
    'api-football',
    mundo2Fixtures('e2e2', {
      champions: '2',
      copaDoBrasil: '73',
      mls: 'e2e2-mls',
      paulistao: 'e2e2-sp',
      serieC: 'e2e2-sc',
    }),
  );
  console.log(
    `✔ fase 2: ${Object.entries(ids)
      .map(([k, v]) => `${k} #${v}`)
      .join(', ')}`,
  );
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
