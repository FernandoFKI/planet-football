/**
 * Etapa "Mundo" com banco LOCAL (nunca o real): grava a liga e a copa de teste
 * (fixtures/worldFixtures.ts) pela ingestão e confere regiões, tabela sem o
 * playoff, grupos, mata-mata e o filtro da agenda. Apaga tudo no fim.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { dbTestsEnabled } from './dbGate';
import { closeDb, getDb } from '../src/db/client';
import * as t from '../src/db/schema';
import {
  computeCupStages,
  computeStandings,
  findCompetitionDetail,
} from '../src/repositories/competition.repository';
import { findCountry, listRegions } from '../src/repositories/geo.repository';
import { listMatchesBetween } from '../src/repositories/match.repository';
import { worldFixtures } from './fixtures/worldFixtures';
import { writeWorld } from './fixtures/writeWorld';

const PROVIDER = 'test-world';

describe.skipIf(!dbTestsEnabled)('Mundo: ligas, copa e regiões (banco local)', () => {
  const db = dbTestsEnabled ? getDb() : (undefined as never);
  const fx = worldFixtures(PROVIDER, { league: 'tw-liga', cup: 'tw-copa' });
  let leagueId = 0;
  let cupId = 0;

  beforeAll(async () => {
    ({ leagueId, cupId } = await writeWorld(db, PROVIDER, fx));
  }, 60_000);

  afterAll(async () => {
    const comps = await db
      .select({ id: t.competitions.id })
      .from(t.competitions)
      .where(eq(t.competitions.provider, PROVIDER));
    const compIds = comps.map((c) => c.id);
    if (compIds.length) {
      const seasons = await db
        .select({ id: t.seasons.id })
        .from(t.seasons)
        .where(inArray(t.seasons.competitionId, compIds));
      const seasonIds = seasons.map((s) => s.id);
      await db.delete(t.matches).where(inArray(t.matches.competitionId, compIds));
      if (seasonIds.length)
        await db.delete(t.seasonGroups).where(inArray(t.seasonGroups.seasonId, seasonIds));
      await db.delete(t.seasons).where(inArray(t.seasons.competitionId, compIds));
      await db.delete(t.competitions).where(inArray(t.competitions.id, compIds));
    }
    const clubs = await db
      .select({ id: t.clubs.id })
      .from(t.clubs)
      .where(eq(t.clubs.provider, PROVIDER));
    if (clubs.length)
      await db.delete(t.clubStadiums).where(
        inArray(
          t.clubStadiums.clubId,
          clubs.map((c) => c.id),
        ),
      );
    await db.delete(t.clubs).where(eq(t.clubs.provider, PROVIDER));
    await db.delete(t.stadiums).where(eq(t.stadiums.provider, PROVIDER));
    await closeDb();
  });

  it('cidades do Reino Unido entram com a região do globo', async () => {
    const gb = await findCountry(db, 'GB');
    const regions = await listRegions(db, gb!.id);
    expect(regions).toHaveLength(12);
    const count = (id: string) => regions.find((r) => r.id === id)!.stadiumCount;
    expect(count('GB-LO')).toBeGreaterThanOrEqual(1);
    expect(count('GB-NW')).toBeGreaterThanOrEqual(2); // Manchester e Liverpool
    expect(count('GB-SCT')).toBeGreaterThanOrEqual(2); // Glasgow e Edimburgo
  });

  it('a tabela da liga ignora o playoff de rebaixamento', async () => {
    const table = await computeStandings(db, leagueId, '2024');
    expect(table!.rows).toHaveLength(18);
    expect(table!.matchesCounted).toBe(18 * 17);
    expect(table!.rows.some((r) => r.club.name === 'Clube Teste Coventry')).toBe(false);
    expect(table!.rows.every((r) => r.played === 34)).toBe(true);
    const detail = await findCompetitionDetail(db, leagueId);
    expect(detail!.stages).toEqual({ league: true, groups: false, knockout: false });
  });

  it('a copa tem os grupos oficiais e o mata-mata decidido', async () => {
    const stages = await computeCupStages(db, cupId, '2024');
    expect(stages!.groups.map((g) => [g.name, g.rows.length, g.provisional])).toEqual([
      ['Grupo A', 4, false],
      ['Grupo B', 4, false],
    ]);
    expect(stages!.groups.every((g) => g.rows.every((r) => r.played === 6))).toBe(true);
    expect(stages!.knockout.map((r) => r.round)).toEqual(['Semifinal', 'Final']);
    const [semi1, semi2] = stages!.knockout[0].ties;
    // 1 x 0 na ida e 2 x 1 na volta (2 x 2 no agregado): o mandante da volta passa nos pênaltis
    expect(semi1.aggregate).toEqual([2, 2]);
    expect(semi1.penalties).toEqual([2, 4]);
    expect(semi1.winnerId).toBe(semi1.teamB.id);
    expect(semi2.winnerId).toBe(semi2.teamA.id);
    const final = stages!.knockout[1].ties[0];
    expect(final.legs).toHaveLength(1);
    expect(final.winnerId).toBe(final.teamA.id);
    const detail = await findCompetitionDetail(db, cupId);
    expect(detail!.stages).toEqual({ league: false, groups: true, knockout: true });
  });

  it('a agenda filtra por campeonato', async () => {
    const from = new Date(Date.UTC(2024, 7, 1));
    const to = new Date(Date.UTC(2024, 11, 31));
    const all = await listMatchesBetween(db, from, to);
    const onlyLeague = await listMatchesBetween(db, from, to, leagueId);
    expect(onlyLeague.length).toBeGreaterThan(0);
    expect(onlyLeague.every((m) => m.competition.id === leagueId)).toBe(true);
    expect(all.some((m) => m.competition.id === cupId)).toBe(true);
  });
});
