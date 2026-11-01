/**
 * Classificação e rodadas contra o banco real, com uma mini-temporada sintética
 * (4 clubes, 3 rodadas) gravada pelo mesmo caminho da ingestão.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { eq, inArray } from 'drizzle-orm';
import type { StandingsDTO } from '@pf/shared';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import type { PlanetMatch, PlanetTeam } from '../src/domain/models';
import { IngestionWriter } from '../src/ingestion/writer';

const PROVIDER = 'test-season';
const team = (id: string, name: string): PlanetTeam => ({
  externalId: id,
  name,
  code: null,
  logoUrl: null,
  countryName: 'Brazil',
  venue: null,
});
const A = team('a', 'Flamengo');
const B = team('b', 'Palmeiras');
const C = team('c', 'Bahia');
const D = team('d', 'Vitoria');

let n = 0;
const match = (
  round: number,
  home: PlanetTeam,
  away: PlanetTeam,
  hs: number | null,
  as: number | null,
): PlanetMatch => ({
  externalId: `m${++n}`,
  competition: {
    externalId: '9999',
    name: 'Liga Teste',
    countryName: 'Brazil',
    logoUrl: null,
    type: 'LEAGUE',
  },
  season: '2030',
  round: `Rodada ${round}`,
  home,
  away,
  venue: null,
  status: hs === null ? 'SCHEDULED' : 'FINISHED',
  providerStatus: hs === null ? 'NS' : 'FT',
  currentPeriod: null,
  minute: null,
  extraMinute: null,
  homeScore: hs,
  awayScore: as,
  homePenalties: null,
  awayPenalties: null,
  scheduledAtUtc: new Date(Date.UTC(2030, 4, round, 20, n)),
  startedAtUtc: null,
});

describe.skipIf(!env.databaseUrl)('competição (banco real)', () => {
  const app = createApp();
  const db = env.databaseUrl ? getDb() : (undefined as never); // a coleta roda mesmo com skipIf
  let competitionId = 0;

  beforeAll(async () => {
    const writer = new IngestionWriter(db, PROVIDER);
    await writer.matches([
      match(1, A, B, 2, 0),
      match(1, C, D, 1, 1),
      match(2, B, C, 3, 1),
      match(2, D, A, 0, 0),
      match(3, A, C, null, null),
      match(3, B, D, null, null),
    ]);
    const [c] = await db.select().from(t.competitions).where(eq(t.competitions.provider, PROVIDER));
    competitionId = c.id;
  });

  afterAll(async () => {
    const ms = await db
      .select({ id: t.matches.id })
      .from(t.matches)
      .where(eq(t.matches.provider, PROVIDER));
    if (ms.length)
      await db.delete(t.matches).where(
        inArray(
          t.matches.id,
          ms.map((m) => m.id),
        ),
      );
    await db.delete(t.seasons).where(eq(t.seasons.provider, PROVIDER));
    await db.delete(t.competitions).where(eq(t.competitions.provider, PROVIDER));
    await db.delete(t.clubs).where(eq(t.clubs.provider, PROVIDER));
    await closeDb();
  });

  it('dados da competição com temporadas', async () => {
    const res = await request(app).get(`/api/competitions/${competitionId}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: 'Liga Teste',
      seasons: ['2030'],
      currentSeason: '2030',
    });
  });

  it('classificação só com partidas encerradas, nomes do catálogo e forma', async () => {
    const res = await request(app).get(`/api/competitions/${competitionId}/standings`);
    const s = res.body as StandingsDTO;
    expect(s.matchesCounted).toBe(4);
    expect(s.rows.map((r) => r.club.name)).toEqual(['Flamengo', 'Palmeiras', 'Vitória', 'Bahia']);
    expect(s.rows[0]).toMatchObject({ played: 2, points: 4, goalDifference: 2, form: ['W', 'D'] });
    expect(s.rows[3]).toMatchObject({ points: 1, goalDifference: -2 });
    expect(s.zones).toEqual([]); // liga sem faixas configuradas
  });

  it('rodadas em ordem e rodada atual = primeira com jogo pendente', async () => {
    const res = await request(app).get(`/api/competitions/${competitionId}/rounds`);
    expect(res.body).toEqual({
      season: '2030',
      rounds: ['Rodada 1', 'Rodada 2', 'Rodada 3'],
      current: 'Rodada 3',
    });
  });

  it('partidas filtradas por rodada', async () => {
    const res = await request(app).get(
      `/api/competitions/${competitionId}/matches?round=${encodeURIComponent('Rodada 2')}`,
    );
    expect(res.body).toHaveLength(2);
    expect(res.body.every((m: { round: string }) => m.round === 'Rodada 2')).toBe(true);
  });

  it('temporada inexistente é 404', async () => {
    const res = await request(app).get(`/api/competitions/${competitionId}/standings?season=1999`);
    expect(res.status).toBe(404);
  });
});
