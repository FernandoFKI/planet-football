/**
 * Etapa "Mundo — fase 2" com banco LOCAL (nunca o real): grava uma competição
 * de cada formato novo pela ingestão e confere tabela, grupos por pertença,
 * mata-mata com as regras de empate, lista de competições por tipo e o destaque
 * das continentais. Depois mede a importação com um `fetch` falso (respostas no
 * formato da API-Football, nunca a API real): chamadas gastas = estimativa,
 * repetir custa 0 e o orçamento para e retoma. Apaga tudo no fim.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq, inArray } from 'drizzle-orm';
import { dbTestsEnabled } from './dbGate';
import { closeDb, getDb, type Db } from '../src/db/client';
import * as t from '../src/db/schema';
import {
  computeCupStages,
  computeStandings,
  findCompetitionDetail,
  listCompetitions,
  listRounds,
} from '../src/repositories/competition.repository';
import { estimateCalls, importProgress, importSeason } from '../src/ingestion/seasonImport';
import { ApiFootballClient } from '../src/integrations/providers/api-football/client';
import { mundo2Fixtures } from './fixtures/mundo2Fixtures';
import { writeMundo2 } from './fixtures/writeWorld';

const PROVIDER = 'test-mundo2';
/** IDs de teste da importação (fora do catálogo). */
const IMPORT_LEAGUE = '990001';

/** IDs externos exatos dos clubes, estádios e jogadores da importação falsa. */
const IMPORT_IDS = {
  clubs: [1, 2, 3, 4].map((i) => String(990100 + i)),
  stadiums: [1, 2, 3, 4].map((i) => String(990200 + i)),
  players: [1, 2, 3, 4].map((i) => String(990400 + i)),
};

async function cleanup(db: Db, provider: string, competitionExternal?: string, exact = false) {
  const comps = await db
    .select({ id: t.competitions.id })
    .from(t.competitions)
    .where(
      competitionExternal
        ? and(
            eq(t.competitions.provider, provider),
            eq(t.competitions.externalId, competitionExternal),
          )
        : eq(t.competitions.provider, provider),
    );
  const compIds = comps.map((c) => c.id);
  if (compIds.length) {
    const ms = await db
      .select({ id: t.matches.id })
      .from(t.matches)
      .where(inArray(t.matches.competitionId, compIds));
    const matchIds = ms.map((m) => m.id);
    if (matchIds.length) {
      await db.delete(t.lineups).where(inArray(t.lineups.matchId, matchIds));
      await db.delete(t.matchStatistics).where(inArray(t.matchStatistics.matchId, matchIds));
      await db.delete(t.matchEvents).where(inArray(t.matchEvents.matchId, matchIds));
      await db.delete(t.syncState).where(inArray(t.syncState.matchId, matchIds));
      await db.delete(t.matches).where(inArray(t.matches.id, matchIds));
    }
    const seasons = await db
      .select({ id: t.seasons.id })
      .from(t.seasons)
      .where(inArray(t.seasons.competitionId, compIds));
    const seasonIds = seasons.map((s) => s.id);
    if (seasonIds.length) {
      await db.delete(t.seasonGroups).where(inArray(t.seasonGroups.seasonId, seasonIds));
      await db.delete(t.seasonLeaders).where(inArray(t.seasonLeaders.seasonId, seasonIds));
    }
    await db.delete(t.seasons).where(inArray(t.seasons.competitionId, compIds));
    await db.delete(t.competitions).where(inArray(t.competitions.id, compIds));
  }
  const clubWhere = exact
    ? and(eq(t.clubs.provider, provider), inArray(t.clubs.externalId, IMPORT_IDS.clubs))
    : eq(t.clubs.provider, provider);
  const clubs = await db.select({ id: t.clubs.id }).from(t.clubs).where(clubWhere);
  if (clubs.length) {
    await db.delete(t.clubStadiums).where(
      inArray(
        t.clubStadiums.clubId,
        clubs.map((c) => c.id),
      ),
    );
    await db.delete(t.clubs).where(clubWhere);
  }
  await db
    .delete(t.stadiums)
    .where(
      exact
        ? and(
            eq(t.stadiums.provider, provider),
            inArray(t.stadiums.externalId, IMPORT_IDS.stadiums),
          )
        : eq(t.stadiums.provider, provider),
    );
  if (exact)
    await db
      .delete(t.players)
      .where(
        and(eq(t.players.provider, provider), inArray(t.players.externalId, IMPORT_IDS.players)),
      );
}

describe.skipIf(!dbTestsEnabled)('Mundo — fase 2 (banco local)', () => {
  const db = dbTestsEnabled ? getDb() : (undefined as never);
  const fx = mundo2Fixtures('m2');
  let ids: Awaited<ReturnType<typeof writeMundo2>>;

  beforeAll(async () => {
    await cleanup(db, PROVIDER);
    ids = await writeMundo2(db, PROVIDER, fx);
  }, 120_000);

  afterAll(async () => {
    await cleanup(db, PROVIDER);
    await cleanup(db, 'api-football', IMPORT_LEAGUE, true);
  });

  it('Champions: fase de liga numa tabela com as faixas de 2024/25 e países em destaque', async () => {
    const table = await computeStandings(db, ids.champions, '2024');
    expect(table!.rows).toHaveLength(12);
    expect(table!.rows.every((r) => r.played === 4)).toBe(true);
    expect(table!.rows[0].zone).toBe('TOP');
    expect(table!.rows[8].zone).toBe('TOP_QUALIFYING');
    expect(table!.tiebreakNote).toContain('pontos dos adversários');
    const detail = await findCompetitionDetail(db, ids.champions);
    expect(detail!.kind).toBe('CONTINENTAL');
    expect(detail!.stages).toEqual({ league: true, groups: false, knockout: true });
    expect(detail!.countries).toEqual(expect.arrayContaining(['GB', 'ES', 'DE', 'FR', 'IT']));
    expect(detail!.rules.sources.length).toBeGreaterThan(0);
    const stages = await computeCupStages(db, ids.champions, '2024');
    expect(stages!.knockout.map((r) => r.round)).toEqual(['Playoff do mata-mata', 'Final']);
    expect(stages!.knockoutNote).toMatch(/sem gol fora/);
  });

  it('MLS: conferências por pertença na classificação e série melhor de 3', async () => {
    const table = await computeStandings(db, ids.mls, '2024');
    expect(table!.groupLabel).toBe('Conferência');
    expect(table!.groups!.map((g) => [g.name, g.rows.length])).toEqual([
      ['Conferência Leste', 3],
      ['Conferência Oeste', 3],
    ]);
    // todos os 5 jogos do clube contam, inclusive contra a outra conferência
    expect(table!.groups!.every((g) => g.rows.every((r) => r.played === 5))).toBe(true);
    expect(table!.groups![0].rows[0].zone).toBe('TOP');
    const detail = await findCompetitionDetail(db, ids.mls);
    expect(detail!.stages.groups).toBe(false);
    const stages = await computeCupStages(db, ids.mls, '2024');
    const tie = stages!.knockout[0].ties[0];
    expect(stages!.knockout[0].round).toBe('Primeira rodada dos playoffs');
    expect(tie.series).toBe(true);
    expect(tie.aggregate).toEqual([2, 1]);
    expect(tie.winnerId).toBe(tie.teamA.id);
  });

  it('Paulistão: cada grupo com os jogos contra os outros grupos, e a geral', async () => {
    const table = await computeStandings(db, ids.paulistao, '2024');
    expect(table!.rows).toHaveLength(8);
    expect(table!.groups!.map((g) => g.name)).toEqual(['Grupo A', 'Grupo B']);
    expect(
      table!.groups!.every((g) => g.rows.length === 4 && g.rows.every((r) => r.played === 4)),
    ).toBe(true);
    expect(table!.groups![0].rows[1].zone).toBe('TOP');
    expect(table!.groups![0].rows[2].zone).toBeNull();
    const detail = await findCompetitionDetail(db, ids.paulistao);
    expect(detail!.kind).toBe('STATE');
    expect(detail!.rules.confirmed).toBe(true);
    const final = (await computeCupStages(db, ids.paulistao, '2024'))!.knockout[0].ties[0];
    expect(final.penalties).toEqual([4, 3]);
    expect(final.winnerId).toBe(final.teamA.id);
  });

  it('Copa do Brasil: 1ª fase com empate classifica o visitante; pênaltis depois', async () => {
    const stages = await computeCupStages(db, ids.copaDoBrasil, '2024');
    expect(stages!.knockout.map((r) => r.round)).toEqual([
      'Primeira fase',
      'Segunda fase',
      'Oitavas de final',
    ]);
    const draw = stages!.knockout[0].ties.find((x) => x.aggregate?.[0] === x.aggregate?.[1])!;
    expect(draw.winnerId).toBe(draw.teamB.id);
    expect(draw.decidedBy).toBe('away');
    const second = stages!.knockout[1].ties[0];
    expect(second.winnerId).toBe(second.teamB.id);
    expect(second.decidedBy).toBeNull();
    const r16 = stages!.knockout[2].ties[0];
    expect(r16.aggregate).toEqual([2, 2]);
    expect(r16.winnerId).toBe(r16.teamB.id);
    expect(stages!.knockoutNote).toMatch(/visitante/);
    const detail = await findCompetitionDetail(db, ids.copaDoBrasil);
    expect(detail!.kind).toBe('CUP');
    expect(detail!.stages).toEqual({ league: false, groups: false, knockout: true });
  });

  it('Série C: 1ª fase na tabela, grupos da 2ª fase e a ordem das rodadas', async () => {
    const table = await computeStandings(db, ids.serieC, '2024');
    expect(table!.rows.every((r) => r.played === 7)).toBe(true);
    expect(table!.rows[7].zone).toBe('TOP');
    const stages = await computeCupStages(db, ids.serieC, '2024');
    expect(stages!.groups.map((g) => [g.name, g.rows.length])).toEqual([
      ['Grupo B', 4],
      ['Grupo C', 4],
    ]);
    expect(stages!.groups.every((g) => g.rows.every((r) => r.played === 6))).toBe(true);
    expect(stages!.groups[0].rows[1].zoneText).toContain('acesso à Série B');
    const detail = await findCompetitionDetail(db, ids.serieC);
    expect(detail!.stages).toEqual({ league: true, groups: true, knockout: true });
    const rounds = await listRounds(db, ids.serieC, '2024');
    expect(rounds!.rounds.indexOf('Rodada 7')).toBeLessThan(
      rounds!.rounds.indexOf('Segunda fase, rodada 1'),
    );
  });

  it('lista de competições com país, tipo e divisão (MySQL 8 com ONLY_FULL_GROUP_BY)', async () => {
    const list = await listCompetitions(db);
    const mine = list.filter((c) => Object.values(ids).includes(c.id));
    const by = (id: number) => mine.find((c) => c.id === id)!;
    expect(by(ids.champions)).toMatchObject({ kind: 'CONTINENTAL', country: null });
    expect(by(ids.paulistao)).toMatchObject({ kind: 'STATE', country: { code: 'BR' } });
    expect(by(ids.serieC)).toMatchObject({ kind: 'LEAGUE', tier: 3 });
    expect(by(ids.mls)).toMatchObject({ kind: 'LEAGUE', country: { code: 'US' } });
    expect(by(ids.copaDoBrasil).matchCount).toBe(5);
  });
});

// ─────────────── custo da importação (fetch falso) ───────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
function fakeApi(fetchLog: string[]) {
  const teams = [1, 2, 3, 4].map((i) => ({
    team: { id: 990100 + i, name: `Clube Teste Importação ${i}`, country: 'USA', logo: null },
    venue: {
      id: 990200 + i,
      name: `Estádio Teste Importação ${i}`,
      city: 'Atlanta, Georgia',
      capacity: 1000,
    },
  }));
  const pairs = [
    [1, 2],
    [3, 4],
    [1, 3],
    [2, 4],
    [1, 4],
    [2, 3],
  ];
  const fixture = (n: number): any => {
    const [h, a] = pairs[n];
    return {
      fixture: {
        id: 990300 + n,
        date: new Date(Date.UTC(2024, 2, 2 + n * 7, 0, 30)).toISOString(),
        status: { short: 'FT', elapsed: 90, extra: null },
        venue: { id: 990200 + h, name: `Estádio Teste Importação ${h}`, city: 'Atlanta, Georgia' },
        periods: { first: null },
      },
      league: {
        id: Number(IMPORT_LEAGUE),
        name: 'Major League Soccer',
        country: 'USA',
        logo: null,
        season: 2024,
        round: `Regular Season - ${Math.floor(n / 2) + 1}`,
      },
      teams: { home: teams[h - 1].team, away: teams[a - 1].team },
      goals: { home: 1, away: 0 },
      score: { penalty: { home: null, away: null } },
    };
  };
  const ok = (response: unknown) => new Response(JSON.stringify({ errors: [], response }));
  return vi.fn(async (input: string | URL) => {
    const url = new URL(String(input));
    const p = url.searchParams;
    fetchLog.push(`${url.pathname}?${p.toString()}`);
    if (url.pathname === '/teams') return ok(teams);
    if (url.pathname === '/standings')
      return ok([
        {
          league: {
            standings: [
              teams.slice(0, 2).map((x) => ({ team: x.team, group: 'Eastern Conference' })),
              teams.slice(2).map((x) => ({ team: x.team, group: 'Western Conference' })),
            ],
          },
        },
      ]);
    if (url.pathname.startsWith('/players')) return ok([]);
    if (url.pathname === '/fixtures' && p.has('ids'))
      return new Response(
        JSON.stringify({
          errors: { plan: 'Free plans do not have access to the ids parameter.' },
          response: [],
        }),
      );
    if (url.pathname === '/fixtures' && p.has('id')) {
      const n = Number(p.get('id')) - 990300;
      const f = fixture(n);
      const [h] = pairs[n];
      return ok([
        {
          ...f,
          events: [
            {
              type: 'Goal',
              detail: 'Normal Goal',
              team: { id: 990100 + h },
              player: { id: 990400 + h, name: `Jogador Teste ${h}` },
              assist: { id: null, name: null },
              time: { elapsed: 10, extra: null },
            },
          ],
          statistics: [],
          lineups: [],
        },
      ]);
    }
    if (url.pathname === '/fixtures') return ok(pairs.map((_, n) => fixture(n)));
    return new Response('{}', { status: 404 });
  });
}
/* eslint-enable @typescript-eslint/no-explicit-any */

describe.skipIf(!dbTestsEnabled)('importação: custo medido = estimativa (fetch falso)', () => {
  const db = dbTestsEnabled ? getDb() : (undefined as never);

  beforeAll(async () => {
    await cleanup(db, 'api-football', IMPORT_LEAGUE, true);
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await cleanup(db, 'api-football', IMPORT_LEAGUE, true);
    // os clubes desta importação são do provedor real: confere que não sobrou nada
    const left = await db
      .select({ id: t.clubs.id })
      .from(t.clubs)
      .where(
        and(eq(t.clubs.provider, 'api-football'), inArray(t.clubs.externalId, IMPORT_IDS.clubs)),
      );
    expect(left).toEqual([]);
    await closeDb();
  });

  it('primeira vez: times + partidas + conferências + detalhes + líderes (+1 do teste de lote)', async () => {
    const log: string[] = [];
    vi.stubGlobal('fetch', fakeApi(log));
    const cacheDir = mkdtempSync(join(tmpdir(), 'pf-import-'));
    const client = new ApiFootballClient({
      key: 'teste',
      cacheDir,
      preferCache: true,
      minIntervalMs: 0,
    });
    const r = await importSeason(db, client, {
      league: IMPORT_LEAGUE,
      season: '2024',
      details: 40,
      noBatchFlag: join(cacheDir, '.sem-lote'),
    });
    expect(r.stoppedBy).toBeNull();
    expect(r.snapshots).toBe(6);
    expect(r.groupsLine).toMatch(/4 clubes com conferência/);
    expect(client.calls).toBe(
      estimateCalls({ details: 40, finished: 6, standings: true, firstRun: true }),
    );
    expect(log.some((u) => u.includes('ids='))).toBe(true);

    // de novo, com o mesmo cache: 0 chamadas e nada pendente
    const again = new ApiFootballClient({
      key: 'teste',
      cacheDir,
      preferCache: true,
      minIntervalMs: 0,
    });
    const r2 = await importSeason(db, again, {
      league: IMPORT_LEAGUE,
      season: '2024',
      details: 40,
      noBatchFlag: join(cacheDir, '.sem-lote'),
    });
    expect(again.calls).toBe(0);
    expect(r2.pendingDetails).toBe(0);
    const p = await importProgress(db, IMPORT_LEAGUE, '2024', 40);
    expect(p).toMatchObject({ imported: true, finished: 6, withDetails: 6 });

    const [comp] = await db
      .select({ id: t.competitions.id })
      .from(t.competitions)
      .where(
        and(
          eq(t.competitions.provider, 'api-football'),
          eq(t.competitions.externalId, IMPORT_LEAGUE),
        ),
      );
    const table = await computeStandings(db, comp.id, '2024');
    expect(table!.groups!.map((g) => g.name)).toEqual(['Conferência Leste', 'Conferência Oeste']);
  }, 60_000);

  it('orçamento: para antes de passar e, no dia seguinte, continua sem repetir chamadas', async () => {
    await cleanup(db, 'api-football', IMPORT_LEAGUE, true);
    const log: string[] = [];
    vi.stubGlobal('fetch', fakeApi(log));
    const cacheDir = mkdtempSync(join(tmpdir(), 'pf-import-'));
    const opts = {
      league: IMPORT_LEAGUE,
      season: '2024',
      details: 40,
      noBatchFlag: join(cacheDir, '.sem-lote'),
    };
    const day1 = new ApiFootballClient({
      key: 'teste',
      cacheDir,
      preferCache: true,
      minIntervalMs: 0,
      maxCalls: 6,
    });
    const r1 = await importSeason(db, day1, opts);
    expect(r1.stoppedBy).toBe('budget');
    expect(day1.calls).toBe(6);
    // teams, fixtures, standings, lote recusado e 2 partidas
    expect(r1.snapshots).toBe(2);
    expect(r1.pendingDetails).toBe(4);

    const day2 = new ApiFootballClient({
      key: 'teste',
      cacheDir,
      preferCache: true,
      minIntervalMs: 0,
    });
    const r2 = await importSeason(db, day2, opts);
    expect(r2.stoppedBy).toBeNull();
    // só o que faltou: 4 partidas e os 2 de líderes
    expect(day2.calls).toBe(6);
    expect(day1.calls + day2.calls).toBe(
      estimateCalls({ details: 40, finished: 6, standings: true, firstRun: true }),
    );
    expect((await importProgress(db, IMPORT_LEAGUE, '2024', 40)).withDetails).toBe(6);
    expect(new Set(log).size).toBe(log.length); // nenhuma chamada repetida
  }, 60_000);
});
