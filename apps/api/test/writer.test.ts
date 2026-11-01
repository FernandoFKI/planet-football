/**
 * Ingestão contra o banco real (precisa de DATABASE_URL e db:reset antes).
 * Usa uma cópia da partida com ID externo próprio para não mexer nos dados de exemplo.
 */
import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import { normalizeSnapshot } from '../src/integrations/providers/api-football/normalizer';
import { IngestionWriter } from '../src/ingestion/writer';

const raw = JSON.parse(
  readFileSync(new URL('./fixtures/api-football/fixture-1180459.json', import.meta.url), 'utf8'),
).response[0];
const PROVIDER = 'test-writer';

describe.skipIf(!env.databaseUrl)('IngestionWriter (banco real)', () => {
  const db = env.databaseUrl ? getDb() : (undefined as never); // a coleta roda mesmo com skipIf

  afterAll(async () => {
    const [m] = await db.select().from(t.matches).where(eq(t.matches.provider, PROVIDER));
    if (m) {
      const lineups = await db.select().from(t.lineups).where(eq(t.lineups.matchId, m.id));
      for (const l of lineups)
        await db.delete(t.lineupPlayers).where(eq(t.lineupPlayers.lineupId, l.id));
      await db.delete(t.lineups).where(eq(t.lineups.matchId, m.id));
      await db.delete(t.matchEvents).where(eq(t.matchEvents.matchId, m.id));
      await db.delete(t.matchStatistics).where(eq(t.matchStatistics.matchId, m.id));
      await db.delete(t.matches).where(eq(t.matches.id, m.id));
    }
    await db.delete(t.players).where(eq(t.players.provider, PROVIDER));
    const clubs = await db.select().from(t.clubs).where(eq(t.clubs.provider, PROVIDER));
    for (const c of clubs) await db.delete(t.clubStadiums).where(eq(t.clubStadiums.clubId, c.id));
    await db.delete(t.clubs).where(eq(t.clubs.provider, PROVIDER));
    await db.delete(t.stadiums).where(eq(t.stadiums.provider, PROVIDER));
    const seasons = await db.select().from(t.seasons).where(eq(t.seasons.provider, PROVIDER));
    for (const s of seasons) await db.delete(t.seasons).where(eq(t.seasons.id, s.id));
    await db.delete(t.competitions).where(eq(t.competitions.provider, PROVIDER));
    await closeDb();
  });

  it('grava a partida completa e é idempotente', async () => {
    const writer = new IngestionWriter(db, PROVIDER);
    const snap = normalizeSnapshot(raw);
    const { matchId } = await writer.snapshot(snap);
    await new IngestionWriter(db, PROVIDER).snapshot(normalizeSnapshot(raw)); // de novo

    const [match] = await db.select().from(t.matches).where(eq(t.matches.id, matchId));
    expect([match.homeScore, match.awayScore]).toEqual([4, 1]);
    expect(match.locationSource).toBe('STADIUM'); // São Januário está no catálogo

    const events = await db.select().from(t.matchEvents).where(eq(t.matchEvents.matchId, matchId));
    expect(events).toHaveLength(19);
    expect(events.every((e) => e.status === 'VALID')).toBe(true);

    const stats = await db
      .select()
      .from(t.matchStatistics)
      .where(eq(t.matchStatistics.matchId, matchId));
    expect(stats).toHaveLength(34);

    const lineups = await db.select().from(t.lineups).where(eq(t.lineups.matchId, matchId));
    expect(lineups.map((l) => l.formation).sort()).toEqual(['4-1-3-2', '4-2-3-1']);

    const [vasco] = await db
      .select()
      .from(t.clubs)
      .where(and(eq(t.clubs.provider, PROVIDER), eq(t.clubs.externalId, '133')));
    expect(vasco.name).toBe('Vasco da Gama'); // ajuste editorial do catálogo
    expect(vasco.primaryColor).toBe('#000000');
  });

  it('regressão: regravar a partida atualiza placar, status e minuto', async () => {
    const live = structuredClone(raw);
    live.fixture.status = { long: 'Second Half', short: '2H', elapsed: 70, extra: null };
    live.goals = { home: 2, away: 2 };
    await new IngestionWriter(db, PROVIDER).snapshot(normalizeSnapshot(live));
    let [m] = await db.select().from(t.matches).where(eq(t.matches.provider, PROVIDER));
    expect([m.status, m.currentPeriod, m.minute, m.homeScore, m.awayScore]).toEqual([
      'LIVE',
      '2H',
      70,
      2,
      2,
    ]);

    await new IngestionWriter(db, PROVIDER).snapshot(normalizeSnapshot(raw)); // volta ao final real
    [m] = await db.select().from(t.matches).where(eq(t.matches.provider, PROVIDER));
    expect([m.status, m.currentPeriod, m.homeScore, m.awayScore]).toEqual(['FINISHED', null, 4, 1]);
  });

  it('gol que some em 2 snapshots seguidos vira CANCELADO; troca de autor vira CORRIGIDO', async () => {
    const cut = structuredClone(raw);
    const last = cut.events.at(-1); // gol do David, 90+3
    cut.events = cut.events.slice(0, -1);
    cut.events[0].player = { id: 999, name: 'Autor Corrigido' }; // gol do André Silva, 10'

    await new IngestionWriter(db, PROVIDER).snapshot(normalizeSnapshot(cut));
    await new IngestionWriter(db, PROVIDER).snapshot(normalizeSnapshot(cut));

    const [m] = await db.select().from(t.matches).where(eq(t.matches.provider, PROVIDER));
    const events = await db.select().from(t.matchEvents).where(eq(t.matchEvents.matchId, m.id));
    const at = (min: number, extra: number | null) =>
      events.find((e) => e.minute === min && e.extraMinute === extra && e.type === 'GOAL')!;

    expect(at(last.time.elapsed, last.time.extra).status).toBe('CANCELLED');
    expect(at(10, null).status).toBe('CORRECTED');
  });
});
