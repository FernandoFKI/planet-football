/**
 * Ciclo de vida de uma partida no agendador, com provedor falso e relógio
 * controlado, contra o banco real.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import type { MatchSnapshot, MatchStatus, PlanetMatch, PlanetTeam } from '../src/domain/models';
import type { FootballProvider } from '../src/integrations/providers/types';
import { IngestionWriter } from '../src/ingestion/writer';
import { LiveService } from '../src/live/liveService';
import { LiveScheduler } from '../src/live/scheduler';

const PROVIDER = 'test-sched';
const T0 = new Date('2030-06-01T18:00:00Z');
const KICKOFF = new Date(T0.getTime() + 60 * 60_000);
const min = (n: number) => new Date(T0.getTime() + n * 60_000);

const team = (id: string, name: string): PlanetTeam => ({
  externalId: id,
  name,
  code: null,
  logoUrl: null,
  countryName: 'Brazil',
  venue: null,
});
const COMPETITION = {
  externalId: '7777',
  name: 'Liga Agenda',
  countryName: 'Brazil',
  logoUrl: null,
  type: 'LEAGUE' as const,
};

/** Provedor falso: o teste muda `state` para simular a partida andando. */
class FakeProvider implements FootballProvider {
  readonly name = PROVIDER;
  state: { status: MatchStatus; home: number | null; away: number | null; minute: number | null } =
    {
      status: 'SCHEDULED',
      home: null,
      away: null,
      minute: null,
    };
  fail = false;
  calls = { byDate: 0, snapshots: 0 };

  match(): PlanetMatch {
    return {
      externalId: 'sched-1',
      competition: COMPETITION,
      season: '2030',
      round: 'Rodada 1',
      home: team('h', 'Bahia'),
      away: team('a', 'Fortaleza'),
      venue: null,
      status: this.state.status,
      providerStatus:
        this.state.status === 'LIVE' ? '1H' : this.state.status === 'FINISHED' ? 'FT' : 'NS',
      currentPeriod: this.state.status === 'LIVE' ? '1H' : null,
      minute: this.state.minute,
      extraMinute: null,
      homeScore: this.state.home,
      awayScore: this.state.away,
      homePenalties: null,
      awayPenalties: null,
      scheduledAtUtc: KICKOFF,
      startedAtUtc: null,
    };
  }
  async getFixturesByDate(date: string) {
    this.calls.byDate++;
    return date === '2030-06-01' ? [this.match()] : [];
  }
  async getFixtureSnapshots(ids: string[]) {
    this.calls.snapshots++;
    if (this.fail) throw new Error('timeout');
    const snapshot: MatchSnapshot = {
      match: this.match(),
      events: [],
      statistics: [],
      lineups: [],
      capturedAtUtc: new Date(),
    };
    return ids.map(() => ({ ok: true as const, snapshot }));
  }
  async getLiveFixtures() {
    return [];
  }
  async getSeasonFixtures() {
    return [];
  }
  async getSeasonTeams() {
    return [];
  }
}

describe.skipIf(!env.databaseUrl)('LiveScheduler (banco real)', () => {
  const db = env.databaseUrl ? getDb() : (undefined as never); // a coleta roda mesmo com skipIf
  const provider = new FakeProvider();
  const emitted: { event: string; payload: { direction?: string } }[] = [];
  const live = new LiveService(
    db,
    (_rooms, event, payload) => emitted.push({ event, payload: payload as never }),
    PROVIDER,
  );
  let now = T0;
  const scheduler = new LiveScheduler(db, provider, live, { now: () => now, log: () => {} });
  const state = async () => {
    const [m] = await db.select().from(t.matches).where(eq(t.matches.provider, PROVIDER));
    const [s] = await db.select().from(t.syncState).where(eq(t.syncState.matchId, m.id));
    return { m, s };
  };

  beforeAll(async () => {
    const writer = new IngestionWriter(db, PROVIDER);
    const id = await writer.competition(COMPETITION);
    await db.update(t.competitions).set({ isMonitored: true }).where(eq(t.competitions.id, id));
  });

  afterAll(async () => {
    const ms = await db
      .select({ id: t.matches.id })
      .from(t.matches)
      .where(eq(t.matches.provider, PROVIDER));
    const ids = ms.map((m) => m.id);
    if (ids.length) {
      await db.delete(t.syncState).where(inArray(t.syncState.matchId, ids));
      await db.delete(t.matches).where(inArray(t.matches.id, ids));
    }
    await db.delete(t.seasons).where(eq(t.seasons.provider, PROVIDER));
    await db.delete(t.competitions).where(eq(t.competitions.provider, PROVIDER));
    await db.delete(t.clubs).where(eq(t.clubs.provider, PROVIDER));
    await closeDb();
  });

  it('calendário: grava a partida e a coloca na faixa UPCOMING', async () => {
    await scheduler.tick();
    const { m, s } = await state();
    expect(m.status).toBe('SCHEDULED');
    expect(s.pollTier).toBe('UPCOMING');
    expect(s.nextPollAt.toISOString()).toBe(min(10).toISOString());
    expect(provider.calls.byDate).toBe(2); // hoje e amanhã
    expect(provider.calls.snapshots).toBe(0); // ainda não está na hora
  });

  it('não consulta antes da hora; consulta quando vence', async () => {
    now = min(5);
    await scheduler.tick();
    expect(provider.calls.snapshots).toBe(0);
    now = min(10);
    await scheduler.tick();
    expect(provider.calls.snapshots).toBe(1);
    expect((await state()).s.nextPollAt.toISOString()).toBe(min(20).toISOString());
  });

  it('começou: faixa LIVE a cada 30 s; gol dispara score:update', async () => {
    provider.state = { status: 'LIVE', home: 0, away: 0, minute: 1 };
    now = min(61);
    await scheduler.tick();
    expect((await state()).s.pollTier).toBe('LIVE');

    provider.state = { status: 'LIVE', home: 1, away: 0, minute: 2 };
    now = new Date(min(61).getTime() + 30_000);
    await scheduler.tick();
    const goal = emitted.find((e) => e.event === 'score:update');
    expect(goal?.payload.direction).toBe('up');
    expect((await state()).m.homeScore).toBe(1);
  });

  it('erro do provedor: conta falhas e espera mais', async () => {
    provider.fail = true;
    now = min(63);
    await scheduler.tick();
    const { s } = await state();
    expect(s.consecutiveErrors).toBe(1);
    expect(s.lastError).toBe('timeout');
    expect(s.nextPollAt.getTime() - now.getTime()).toBe(60_000);
    provider.fail = false;
  });

  it('encerrou: COOLDOWN, registra o fim e depois DONE', async () => {
    provider.state = { status: 'FINISHED', home: 2, away: 1, minute: 90 };
    now = min(180);
    await scheduler.tick();
    let st = await state();
    expect(st.s.pollTier).toBe('COOLDOWN');
    expect(st.s.consecutiveErrors).toBe(0);
    expect(st.m.finishedAtUtc?.toISOString()).toBe(min(180).toISOString());

    now = min(260);
    await scheduler.tick();
    st = await state();
    expect(st.s.pollTier).toBe('DONE');

    const calls = provider.calls.snapshots;
    now = min(400);
    await scheduler.tick();
    expect(provider.calls.snapshots).toBe(calls); // encerrada não é mais consultada
  });
});
