/**
 * Grava os dados de teste da etapa "Mundo" (worldFixtures.ts) pelo mesmo caminho
 * da importação: clubes com estádio, partidas e grupos. Só para banco local.
 */
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../src/db/client';
import * as t from '../../src/db/schema';
import { saveGroups } from '../../src/ingestion/groups';
import { IngestionWriter } from '../../src/ingestion/writer';
import type { WorldFixtures } from './worldFixtures';
import type { Mundo2Fixtures } from './mundo2Fixtures';

export async function writeWorld(db: Db, provider: string, fx: WorldFixtures) {
  const writer = new IngestionWriter(db, provider);
  for (const team of fx.teams) await writer.club(team);
  await writer.matches(fx.league.matches);
  await writer.matches(fx.cup.matches);
  await saveGroups(db, fx.cup.competition.externalId, fx.cup.season, fx.cup.groups, provider);
  // primeira e última partida (o site mostra "2024/25" quando atravessa o ano)
  await db.execute(sql`
    update seasons s
    join (
      select season_id, date(min(scheduled_at_utc)) first_day, date(max(scheduled_at_utc)) last_day
      from matches group by season_id
    ) m on m.season_id = s.id
    set s.start_date = m.first_day, s.end_date = m.last_day
    where s.provider = ${provider}`);
  const ids = async (externalId: string) =>
    (
      await db
        .select({ id: t.competitions.id })
        .from(t.competitions)
        .where(
          and(eq(t.competitions.provider, provider), eq(t.competitions.externalId, externalId)),
        )
    )[0].id;
  return {
    leagueId: await ids(fx.league.competition.externalId),
    cupId: await ids(fx.cup.competition.externalId),
    writer,
  };
}

/** Grava os dados de teste da fase 2 (mundo2Fixtures.ts). Devolve o id de cada competição. */
export async function writeMundo2(db: Db, provider: string, fx: Mundo2Fixtures) {
  const writer = new IngestionWriter(db, provider);
  for (const team of fx.teams) await writer.club(team);
  const out: Record<string, number> = {};
  for (const key of ['champions', 'mls', 'paulistao', 'copaDoBrasil', 'serieC'] as const) {
    const c = fx[key];
    await writer.matches(c.matches);
    if (c.groups.length)
      await saveGroups(db, c.competition.externalId, c.season, c.groups, provider);
    const [row] = await db
      .select({ id: t.competitions.id })
      .from(t.competitions)
      .where(
        and(
          eq(t.competitions.provider, provider),
          eq(t.competitions.externalId, c.competition.externalId),
        ),
      );
    out[key] = row.id;
  }
  await db.execute(sql`
    update seasons s
    join (
      select season_id, date(min(scheduled_at_utc)) first_day, date(max(scheduled_at_utc)) last_day
      from matches group by season_id
    ) m on m.season_id = s.id
    set s.start_date = m.first_day, s.end_date = m.last_day
    where s.provider = ${provider}`);
  return out as Record<'champions' | 'mls' | 'paulistao' | 'copaDoBrasil' | 'serieC', number>;
}
