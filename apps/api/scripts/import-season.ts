/**
 * Importa uma temporada inteira da API-Football para o banco.
 *
 *   npm run import:season -w @pf/api -- --season 2024
 *
 * Opções:
 *   --league 71      liga (71 = Brasileirão Série A)
 *   --season 2024    temporada (o plano gratuito libera 2022 a 2024)
 *   --details 40     quantas partidas encerradas recebem eventos, estatísticas e
 *                    escalações. Plano pago: 20 por chamada. Plano gratuito: 1 por
 *                    chamada (cota de 100/dia). Use "all" para todas.
 *   --refresh        ignora as respostas já salvas e chama a API de novo
 *
 * Custo típico: 1 chamada de times + 1 de partidas + detalhes (ver acima) + 2 da
 * artilharia e assistências oficiais (import:leaders).
 * Rodar de novo continua de onde parou: só busca partidas ainda sem detalhes.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';
import { ApiFootballProvider } from '../src/integrations/providers/api-football/provider';
import { importLeaders } from '../src/ingestion/leaders';
import { IngestionWriter } from '../src/ingestion/writer';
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
  const detailsArg = arg('details', '40');
  const refresh = process.argv.includes('--refresh');

  const key = process.env.API_FOOTBALL_KEY;
  if (!key) throw new Error('Falta API_FOOTBALL_KEY no apps/api/.env');
  if (!env.databaseUrl) throw new Error('Falta DATABASE_URL no apps/api/.env');

  const log = (m: string) => console.log(m);
  const cacheDir = join(process.cwd(), 'replays', 'raw', 'cache');
  // O plano gratuito recusa partidas em lote (`ids`): depois da primeira recusa,
  // fica anotado no cache e as próximas importações não gastam chamada testando.
  const noBatchFlag = join(cacheDir, '.sem-lote');
  const client = new ApiFootballClient({
    key,
    cacheDir,
    preferCache: !refresh,
    log,
  });
  const warnings: string[] = [];
  const provider = new ApiFootballProvider(client, (w) => warnings.push(w), {
    batch: !existsSync(noBatchFlag),
  });
  const db = getDb();
  const writer = new IngestionWriter(db, provider.name);

  console.log(`\nImportando liga ${league}, temporada ${season}\n`);

  // 1. Times e estádios
  const teams = await provider.getSeasonTeams(league, season);
  for (const team of teams) await writer.club(team);
  console.log(`  → ${teams.length} clubes`);

  // 2. Partidas da temporada
  const fixtures = await provider.getSeasonFixtures(league, season);
  if (!fixtures.length) throw new Error('A API não devolveu partidas para essa liga/temporada.');
  const ids = await writer.matches(fixtures);
  console.log(`  → ${fixtures.length} partidas`);

  const competitionId = await writer.competition(fixtures[0].competition);
  await db
    .update(t.competitions)
    .set({ isMonitored: true })
    .where(eq(t.competitions.id, competitionId));
  // primeira e última partida da temporada: o site mostra "2024/25" quando atravessa o ano
  await db.execute(sql`
    update seasons s
    join (
      select season_id, date(min(scheduled_at_utc)) first_day, date(max(scheduled_at_utc)) last_day
      from matches where competition_id = ${competitionId} group by season_id
    ) m on m.season_id = s.id
    set s.start_date = m.first_day, s.end_date = m.last_day`);

  // 3. Detalhes das partidas encerradas mais recentes que ainda não têm eventos
  const finished = fixtures
    .filter((f) => f.status === 'FINISHED')
    .sort((a, b) => b.scheduledAtUtc.getTime() - a.scheduledAtUtc.getTime());
  const matchIds = finished.map((f) => ids.get(f.externalId)!).filter(Boolean);
  const withEvents = new Set(
    matchIds.length
      ? (
          await db
            .select({ matchId: t.matchEvents.matchId })
            .from(t.matchEvents)
            .where(inArray(t.matchEvents.matchId, matchIds))
            .groupBy(t.matchEvents.matchId)
        ).map((r) => r.matchId)
      : [],
  );
  const pending = finished.filter((f) => !withEvents.has(ids.get(f.externalId)!));
  const limit = detailsArg === 'all' ? pending.length : Number(detailsArg);
  const toFetch = pending.slice(0, limit).map((f) => f.externalId);

  if (toFetch.length) {
    console.log(
      `\n  Detalhes de ${toFetch.length} partidas (no plano gratuito, 1 chamada por partida, ~6 s cada)…`,
    );
    const results = await provider.getFixtureSnapshots(toFetch);
    if (!provider.batchAllowed) writeFileSync(noBatchFlag, 'plano sem o parâmetro ids\n');
    for (const r of results) {
      if (r.ok) await writer.snapshot(r.snapshot);
      else warnings.push(`partida ${r.externalId}: ${r.reason}`);
    }
  }

  // Artilharia e assistências oficiais (2 chamadas; do cache quando já buscadas)
  console.log('\n  Artilharia e assistências oficiais…');
  await importLeaders(db, client, league, season).catch((e) =>
    warnings.push(`líderes: ${e instanceof Error ? e.message : e}`),
  );

  // Escudos e logos para o cache local: não gastam cota da API (CDN pública).
  console.log('\n  Baixando escudos e logos…');
  await prefetchMedia(db);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(t.matches)
    .where(and(eq(t.matches.competitionId, competitionId)));

  const s = writer.stats;
  console.log(`
──────────── IMPORTAÇÃO CONCLUÍDA ────────────
Clubes:                 ${s.clubs}
Estádios:               ${s.stadiums}
Partidas na temporada:  ${total}
Com detalhes agora:     ${s.snapshots}
Ainda sem detalhes:     ${pending.length - s.snapshots}
Chamadas usadas:        ${client.calls}
Restantes hoje:         ${client.remainingToday ?? '?'}
Cidades não resolvidas: ${s.unmatched.length ? [...new Set(s.unmatched)].join('; ') : 'nenhuma'}
Avisos:                 ${[...s.warnings, ...warnings].length ? [...new Set([...s.warnings, ...warnings])].slice(0, 10).join('\n                        ') : 'nenhum'}
──────────────────────────────────────────────
`);
}

main()
  .catch((e) => {
    console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
    process.exitCode = 1;
  })
  .finally(closeDb);
