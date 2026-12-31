/**
 * Etapa "Mundo — fase 2": desempates e formatos novos (Champions 2024/25, MLS,
 * EFL, LaLiga Hypermotion, Ligue 2, Série B/C, Copa do Brasil, estaduais),
 * catálogo, descobridor de IDs (com fixture, nunca a API real), orçamento de
 * chamadas e a fila de importação. Times numerados, placares inventados.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { knockoutRounds, membershipTables, resolveTie, type CupMatch } from '../src/domain/cup';
import { roundLabel, roundOrder, roundStage, unknownRounds } from '../src/domain/rounds';
import { computeTable, type FinishedMatch } from '../src/domain/standings';
import { normalizeGroupStandings } from '../src/ingestion/groups';
import { queueEntries, quotaDays } from '../src/ingestion/importQueue';
import { estimateCalls, needsStandingsCall } from '../src/ingestion/seasonImport';
import { resolveCompetition, tiebreakText, zoneAt } from '../src/integrations/catalog/competitions';
import {
  discoverLeague,
  entryFor,
  leagueCandidates,
  pickCandidate,
  withLeagueId,
} from '../src/integrations/catalog/discover';
import {
  CATALOG,
  catalogDisplayName,
  catalogEntry,
  findCatalogEntry,
  readLeagueIds,
  setLeagueIdsForTests,
} from '../src/integrations/catalog/leagueCatalog';
import {
  readStateFormats,
  rulesForSlug,
  competitionFormats,
} from '../src/integrations/catalog/rules';
import {
  ApiFootballClient,
  BudgetExceededError,
} from '../src/integrations/providers/api-football/client';

let day = 0;
const m = (home: number, away: number, hs: number, as: number): FinishedMatch => ({
  homeTeamId: home,
  awayTeamId: away,
  homeScore: hs,
  awayScore: as,
  scheduledAtUtc: new Date(Date.UTC(2024, 8, 1, 0, day++)),
});
const order = (rows: { teamId: number }[]) => rows.map((r) => r.teamId);
const rules = (slug: string, season = '2024') => rulesForSlug(slug, season);

describe('fases novas', () => {
  it('Champions 2024/25: fase de liga conta na tabela; playoff do mata-mata vem antes das oitavas', () => {
    expect(roundLabel('League Stage - 8')).toBe('Fase de liga, rodada 8');
    expect(roundStage('League Stage - 1')).toBe('LEAGUE');
    expect(roundStage('Knockout Round Play-offs')).toBe('KNOCKOUT');
    expect(roundLabel('Play-offs')).toBe('Playoff de classificação');
    expect(roundStage('Play-offs')).toBe('QUALIFYING');
    const list = ['Oitavas de final', 'Playoff do mata-mata', 'Fase de liga, rodada 2', 'Final'];
    expect([...list].sort((a, b) => roundOrder(a) - roundOrder(b))).toEqual([
      'Fase de liga, rodada 2',
      'Playoff do mata-mata',
      'Oitavas de final',
      'Final',
    ]);
  });

  it('Série C: a segunda fase é de grupos e vem depois das 19 rodadas', () => {
    expect(roundLabel('2nd Phase - 3')).toBe('Segunda fase, rodada 3');
    expect(roundStage('Segunda fase, rodada 3')).toBe('GROUP');
    expect(roundOrder('Segunda fase, rodada 1')).toBeGreaterThan(roundOrder('Rodada 19'));
  });

  it('MLS e playoffs de acesso', () => {
    expect(roundLabel('Wild Card Round')).toBe('Wild card');
    expect(roundLabel('Round One')).toBe('Primeira rodada dos playoffs');
    expect(roundLabel('Conference Semi-finals')).toBe('Semifinal de conferência');
    expect(roundLabel('MLS Cup')).toBe('Final');
    expect(roundLabel('Promotion Play-offs - Semi-finals')).toBe('Playoff de acesso');
    expect(roundStage('Promotion Play-offs - Final')).toBe('PLAYOFF');
  });

  it('rodadas sem regra aparecem no aviso da importação', () => {
    expect(
      unknownRounds([
        'Regular Season - 1',
        'Taça Guanabara - Final',
        null,
        'Taça Guanabara - Final',
      ]),
    ).toEqual(['Taça Guanabara - Final']);
  });
});

describe('Champions 2024/25 (art. 18)', () => {
  const tb = rules('champions-league').tiebreaks;

  it('gols fora desempatam quem tem pontos, saldo e gols iguais', () => {
    // 1 e 2: uma vitória por 2 x 1 cada; 1 venceu em casa, 2 venceu fora
    const t = computeTable([m(1, 3, 2, 1), m(4, 2, 1, 2)], [], String, tb);
    expect(order(t).indexOf(2)).toBeLessThan(order(t).indexOf(1));
  });

  it('adversários (pontos somados) só desempatam com a fase encerrada', () => {
    // 1 e 2 vencem 1 x 0 fora; o 3 (adversário do 1) depois vence; o 4 (do 2) perde
    const games = [m(3, 1, 0, 1), m(4, 2, 0, 1), m(3, 5, 1, 0), m(6, 4, 1, 0)];
    const name = (id: number) => String(10 - id); // "8" (o 2) vem antes de "9" (o 1)
    const before = (t: { teamId: number }[]) => order(t).indexOf(1) < order(t).indexOf(2);
    expect(before(computeTable(games, [], name, tb, { phaseComplete: false }))).toBe(false);
    expect(before(computeTable(games, [], name, tb, { phaseComplete: true }))).toBe(true);
  });

  it('faixas: 1 a 8 oitavas, 9 a 24 playoff, 25 a 36 eliminados', () => {
    const z = rules('champions-league').zones;
    expect(zoneAt(z, 8)?.label).toBe('Oitavas de final');
    expect(zoneAt(z, 9)?.zone).toBe('TOP_QUALIFYING');
    expect(zoneAt(z, 24)?.zone).toBe('TOP_QUALIFYING');
    expect(zoneAt(z, 25)?.label).toBe('Eliminado');
  });
});

describe('MLS 2024', () => {
  const tb = rules('mls').tiebreaks;
  it('vitórias antes do saldo; depois saldo fora e saldo em casa', () => {
    // 1: V V D D (6 pts); 2: V E E E (6 pts): 1 tem mais vitórias
    const games = [m(1, 9, 1, 0), m(1, 8, 1, 0), m(7, 1, 1, 0), m(6, 1, 1, 0)];
    games.push(m(2, 9, 1, 0), m(2, 8, 0, 0), m(7, 2, 0, 0), m(6, 2, 0, 0));
    expect(order(computeTable(games, [], String, tb)).indexOf(1)).toBeLessThan(
      order(computeTable(games, [], String, tb)).indexOf(2),
    );
  });
  it('mesmas vitórias, saldo e gols: saldo fora decide', () => {
    // 1 vence fora 2 x 0 e perde em casa 0 x 1; 2 vence em casa 2 x 0 e perde fora 0 x 1
    const games = [m(9, 1, 0, 2), m(1, 8, 0, 1), m(2, 7, 2, 0), m(6, 2, 1, 0)];
    const t = computeTable(games, [], String, tb);
    expect(order(t).indexOf(1)).toBeLessThan(order(t).indexOf(2));
  });
  it('conferências por pertença (todos os jogos do clube contam)', () => {
    const games = [m(1, 2, 2, 0), m(3, 1, 0, 1), m(2, 4, 1, 0), m(4, 3, 3, 3)];
    const table = computeTable(games, [1, 2, 3, 4], String, tb);
    const conf = new Map([
      [1, 'Conferência Leste'],
      [3, 'Conferência Leste'],
      [2, 'Conferência Oeste'],
      [4, 'Conferência Oeste'],
    ]);
    const groups = membershipTables(table, conf);
    expect(groups.map((g) => [g.name, order(g.rows)])).toEqual([
      ['Conferência Leste', [1, 3]],
      ['Conferência Oeste', [2, 4]],
    ]);
    expect(groups[0].rows[0].played).toBe(2);
  });
  it('1ª rodada em melhor de 3: conta vitórias; jogo empatado vai aos pênaltis', () => {
    const base = { status: 'FINISHED', round: 'Primeira rodada dos playoffs' } as const;
    const g = (
      id: number,
      h: number,
      a: number,
      s: [number, number],
      p: [number, number] | null,
      d: number,
    ): CupMatch => ({
      ...base,
      id,
      homeTeamId: h,
      awayTeamId: a,
      homeScore: s[0],
      awayScore: s[1],
      homePenalties: p?.[0] ?? null,
      awayPenalties: p?.[1] ?? null,
      scheduledAtUtc: new Date(Date.UTC(2024, 9, d)),
    });
    // 1 x 2: 1 vence o 1º, empata o 2º e perde nos pênaltis, vence o 3º
    const games = [
      g(1, 1, 2, [2, 0], null, 1),
      g(2, 2, 1, [1, 1], [5, 4], 5),
      g(3, 1, 2, [1, 0], null, 9),
    ];
    const [round] = knockoutRounds(games, { bestOf: { 'Primeira rodada dos playoffs': 3 } });
    const tie = round.ties[0];
    expect(tie.series).toBe(true);
    expect(tie.aggregate).toEqual([2, 1]);
    expect(tie.winnerId).toBe(1);
    // só dois jogos (1 a 1 na série): ainda sem vencedor
    expect(resolveTie('x', games.slice(0, 2), { bestOf: { x: 3 } }).winnerId).toBeNull();
  });
  it('/standings com conferências e a lista geral: a geral é descartada', () => {
    const entry = (id: number, group: string) => ({ team: { id }, group });
    const res = [
      {
        league: {
          standings: [
            [entry(1, 'Eastern Conference'), entry(2, 'Eastern Conference')],
            [entry(3, 'Western Conference'), entry(4, 'Western Conference')],
            [entry(1, 'MLS'), entry(2, 'MLS'), entry(3, 'MLS'), entry(4, 'MLS')],
          ],
        },
      },
    ];
    expect(normalizeGroupStandings(res)).toEqual([
      { teamExternalId: '1', group: 'Conferência Leste' },
      { teamExternalId: '2', group: 'Conferência Leste' },
      { teamExternalId: '3', group: 'Conferência Oeste' },
      { teamExternalId: '4', group: 'Conferência Oeste' },
    ]);
  });
});

describe('ligas nacionais', () => {
  it('EFL: saldo e gols antes do confronto direto; faixas das três divisões', () => {
    const tb = rules('championship').tiebreaks;
    expect(tb).toEqual(['goalDifference', 'goalsFor', 'headToHead', 'headToHeadGoals']);
    expect(zoneAt(rules('championship').zones, 6)?.label).toBe('Playoff de acesso');
    expect(zoneAt(rules('championship').zones, 22)?.zone).toBe('RELEGATION');
    expect(zoneAt(rules('league-one').zones, 21)?.zone).toBe('RELEGATION');
    expect(zoneAt(rules('league-two').zones, 3)?.label).toBe('Acesso direto');
    expect(zoneAt(rules('league-two').zones, 7)?.label).toBe('Playoff de acesso');
    expect(zoneAt(rules('league-two').zones, 22)).toBeNull();
  });

  it('LaLiga Hypermotion: confronto direto primeiro; 22 clubes', () => {
    const r = rules('laliga-hypermotion');
    expect(r.tiebreaks[0]).toBe('headToHead');
    expect(zoneAt(r.zones, 19)?.zone).toBe('RELEGATION');
    expect(zoneAt(r.zones, 3)?.zone).toBe('TOP_QUALIFYING');
  });

  it('Ligue 2: mesmo critério da Ligue 1 (LFP); 16º no playoff de rebaixamento', () => {
    expect(rules('ligue-2').tiebreaks).toEqual(rulesForSlug('ligue-1', '').tiebreaks);
    expect(zoneAt(rules('ligue-2').zones, 16)?.zone).toBe('RELEGATION_PLAYOFF');
    expect(zoneAt(rules('ligue-2').zones, 5)?.label).toBe('Playoff de acesso');
  });

  it('Saudi Pro League: desempate a confirmar (critério padrão) e 3 rebaixados', () => {
    const r = rules('saudi-pro-league');
    expect(r.tiebreakStatus).toBe('a confirmar');
    expect(r.tiebreaks).toEqual(['wins', 'goalDifference', 'goalsFor']);
    expect(zoneAt(r.zones, 16)?.zone).toBe('RELEGATION');
  });

  it('Série B: confronto direto só entre dois (REC art. 15 §2)', () => {
    const tb = rules('serie-b').tiebreaks;
    // 1, 2 e 3 empatados em tudo; 1 venceu o 2 e o 2 venceu o 3: com 3, sem confronto
    const three = [
      m(1, 2, 1, 0),
      m(2, 3, 1, 0),
      m(3, 1, 1, 0),
      m(9, 1, 0, 0),
      m(9, 2, 0, 0),
      m(9, 3, 0, 0),
    ];
    const t3 = computeTable(three, [], (id) => String.fromCharCode(96 + id), tb);
    expect(order(t3).slice(0, 3)).toEqual([1, 2, 3]); // ordem alfabética (a, b, c)
    // só 1 e 2 empatados: o confronto direto decide
    const two = [
      m(2, 1, 0, 1),
      m(1, 2, 0, 0),
      m(2, 7, 1, 0),
      m(1, 7, 0, 1),
      m(1, 8, 1, 0),
      m(2, 8, 1, 0),
    ];
    const t2 = computeTable(two, [], (id) => (id === 2 ? 'a' : 'b'), tb);
    expect(order(t2).indexOf(1)).toBeLessThan(order(t2).indexOf(2));
  });

  it('Série C 2024: 8 à segunda fase, 4 caem; nos grupos, 2 sobem', () => {
    const r = rules('serie-c');
    expect(zoneAt(r.zones, 8)?.label).toBe('Segunda fase');
    expect(zoneAt(r.zones, 17)?.zone).toBe('RELEGATION');
    expect(r.groups?.mode).toBe('played');
    expect(zoneAt(r.groups!.zones, 2)?.label).toBe('Acesso à Série B');
    expect(r.tiebreaks).not.toContain('headToHeadPair');
    expect(r.groups!.tiebreaks).toContain('headToHeadPair');
  });
});

describe('copas e estaduais', () => {
  const cup = (
    id: number,
    round: string,
    h: number,
    a: number,
    s: [number, number] | null,
    d: number,
    p: [number, number] | null = null,
  ): CupMatch => ({
    id,
    round,
    homeTeamId: h,
    awayTeamId: a,
    homeScore: s?.[0] ?? null,
    awayScore: s?.[1] ?? null,
    homePenalties: p?.[0] ?? null,
    awayPenalties: p?.[1] ?? null,
    status: s ? 'FINISHED' : 'SCHEDULED',
    scheduledAtUtc: new Date(Date.UTC(2024, 1, d)),
  });
  const cdb = rules('copa-do-brasil').knockout!;

  it('Copa do Brasil, 1ª fase: empate em jogo único classifica o visitante', () => {
    const tie = resolveTie('Primeira fase', [cup(1, 'Primeira fase', 10, 20, [1, 1], 1)], cdb);
    expect(tie.winnerId).toBe(20);
    expect(tie.drawRule).toBe('away');
  });

  it('Copa do Brasil, 2ª fase e mata-mata: empate vai aos pênaltis (sem gol fora)', () => {
    const second = resolveTie(
      'Segunda fase',
      [cup(1, 'Segunda fase', 10, 20, [0, 0], 1, [3, 4])],
      cdb,
    );
    expect(second.winnerId).toBe(20);
    // ida 2 x 1 fora, volta 0 x 1 em casa: 2 x 2 no agregado, sem pênaltis = sem vencedor
    const legs = [
      cup(1, 'Oitavas de final', 10, 20, [1, 2], 1),
      cup(2, 'Oitavas de final', 20, 10, [0, 1], 8),
    ];
    expect(resolveTie('Oitavas de final', legs, cdb).winnerId).toBeNull();
  });

  it('Carioca 2024: agregado empatado na semifinal classifica o mais bem colocado', () => {
    const r = rules('carioca');
    const legs = [cup(1, 'Semifinal', 4, 1, [1, 0], 1), cup(2, 'Semifinal', 1, 4, [1, 0], 8)];
    const rank = new Map([
      [1, 1],
      [4, 4],
    ]);
    const tie = resolveTie('Semifinal', legs, { ...r.knockout!, rank });
    expect(tie.winnerId).toBe(1);
    // na final, sem a vantagem: empate sem pênaltis fica sem vencedor
    const final = [cup(3, 'Final', 1, 2, [0, 0], 20), cup(4, 'Final', 2, 1, [1, 1], 27)];
    expect(resolveTie('Final', final, { ...r.knockout!, rank }).winnerId).toBeNull();
  });

  it('Paulistão 2024: grupos por pertença, quartas para os 2 primeiros, 2 caem na geral', () => {
    const r = rules('paulistao');
    expect(r.groups?.mode).toBe('membership');
    expect(r.tableStages).toEqual(['LEAGUE', 'GROUP']);
    expect(zoneAt(r.zones, 15)?.zone).toBe('RELEGATION');
    expect(zoneAt(r.groups!.zones, 2)?.label).toBe('Quartas de final');
  });

  it('Mineiro e Gauchão: desempate a confirmar, com o critério padrão', () => {
    for (const slug of ['mineiro', 'gaucho']) {
      expect(rules(slug).tiebreakStatus).toBe('a confirmar');
      expect(rules(slug).tiebreaks).toEqual(['wins', 'goalDifference', 'goalsFor']);
    }
    expect(rules('mineiro').knockout?.onDraw?.Final).toBe('betterPlaced');
  });

  it('estadual sem regra da temporada cai no "a confirmar"', () => {
    expect(rules('paulistao', '2023').tiebreakStatus).toBe('a confirmar');
    expect(rules('paranaense').zones).toEqual([]);
  });

  it('estaduais.json com erro dá mensagem clara', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pf-estaduais-'));
    const file = join(dir, 'x.json');
    writeFileSync(
      file,
      JSON.stringify({ x: { seasons: { '2024': { zones: [{ zone: 'TOPO' }] } } } }),
    );
    expect(() => readStateFormats(file)).toThrow(/estaduais.json inválido/);
  });
});

describe('catálogo', () => {
  afterEach(() => setLeagueIdsForTests(null));

  it('cada entrada tem regra e as faixas não se sobrepõem', () => {
    const formats = competitionFormats();
    for (const e of CATALOG) {
      expect(formats[e.slug], e.slug).toBeDefined();
      const all = [formats[e.slug].default, ...Object.values(formats[e.slug].seasons)].filter(
        Boolean,
      );
      for (const r of all) {
        for (const zones of [r!.zones, r!.groups?.zones ?? []]) {
          const seen = new Set<number>();
          for (const z of zones) {
            expect(z.from, e.slug).toBeLessThanOrEqual(z.to);
            for (let p = z.from; p <= z.to; p++) {
              expect(seen.has(p), `${e.slug}: posição ${p} em duas faixas`).toBe(false);
              seen.add(p);
            }
          }
        }
        // regra conferida precisa dizer de onde veio
        if (r!.tiebreakStatus !== 'a confirmar' || r!.zonesStatus !== 'a confirmar')
          expect(r!.sources.length, e.slug).toBeGreaterThan(0);
      }
    }
  });

  it('slugs únicos e IDs gravados só para entradas do catálogo, sem repetir', () => {
    const slugs = CATALOG.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const ids = readLeagueIds();
    for (const slug of Object.keys(ids)) expect(slugs).toContain(slug);
    const values = Object.values(ids).map((r) => r.apiFootball);
    expect(new Set(values).size).toBe(values.length);
    for (const r of Object.values(ids)) expect(r.source.length).toBeGreaterThan(10);
    expect(ids['champions-league'].apiFootball).toBe('2');
  });

  it('acha a competição pelo ID e, sem ID, pelo nome e pelo país', () => {
    expect(findCatalogEntry({ provider: 'api-football', externalId: '2' })?.slug).toBe(
      'champions-league',
    );
    const ref = (name: string, countryCode: string | null) =>
      findCatalogEntry({ provider: 'outro', externalId: 'x', name, countryCode })?.slug ?? null;
    expect(ref('Paulista - A1', 'BR')).toBe('paulistao');
    expect(ref('Paulista - A2', 'BR')).toBeNull();
    expect(ref('Copa Paulista', 'BR')).toBeNull();
    expect(ref('Serie A', 'IT')).toBe('serie-a-italia');
    expect(ref('Serie A', 'BR')).toBe('brasileirao');
    expect(ref('Segunda División', 'ES')).toBe('laliga-hypermotion');
    expect(ref('Segunda División RFEF - Group 1', 'ES')).toBeNull();
    expect(ref('Championship', 'GB')).toBe('championship');
    expect(ref('UEFA Champions League', null)).toBe('champions-league');
    expect(ref('Major League Soccer', 'US')).toBe('mls');
    // com ID gravado, o nome não vale para o mesmo provedor (evita confusões)
    expect(
      findCatalogEntry({
        provider: 'api-football',
        externalId: '999',
        name: 'Serie B',
        countryCode: 'BR',
      }),
    ).toBeNull();
  });

  it('nome do site só substitui o do provedor quando é praticamente o mesmo', () => {
    const ref = (name: string, countryName: string) => ({
      provider: 'x',
      externalId: '1',
      name,
      countryName,
    });
    expect(catalogDisplayName(ref('Paulista - A1', 'Brazil'))).toBe('Paulistão');
    expect(catalogDisplayName(ref('Major League Soccer', 'USA'))).toBe('MLS');
    expect(catalogDisplayName(ref('Liga de teste (regras da Bundesliga)', 'Germany'))).toBeNull();
  });

  it('resolveCompetition junta a entrada e a regra da temporada', () => {
    const r = resolveCompetition(
      { provider: 'x', externalId: '1', name: 'League Two', countryCode: 'GB' },
      '2024',
    );
    expect(r.entry?.kind).toBe('LEAGUE');
    expect(r.rules.zones.length).toBe(3);
    expect(tiebreakText(r.rules.tiebreaks)).toBe(
      'Desempate por saldo, gols marcados, confronto direto e gols no confronto direto.',
    );
  });
});

describe('leagues:discover (fixture, sem API real)', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/api-football/leagues-test.json', import.meta.url), 'utf8'),
  );
  const fake = () => {
    const calls: Record<string, string>[] = [];
    return {
      calls,
      get: async (_path: string, params: Record<string, string>) => {
        calls.push(params);
        return fixture[params.country.toLowerCase()]?.response ?? [];
      },
    };
  };

  it('acha o candidato certo e descarta feminino, A2 e Copa Paulista', async () => {
    const client = fake();
    const r = await discoverLeague(client, catalogEntry('paulistao')!, { season: 2024 });
    expect(r.candidates.map((c) => c.id)).toEqual(['9103']);
    expect(r.chosen?.coverage).toEqual({
      events: true,
      lineups: false,
      statistics: false,
      standings: true,
    });
    expect(client.calls).toEqual([{ country: 'Brazil' }]);
    const b = await discoverLeague(client, catalogEntry('serie-b')!, { season: 2024 });
    expect(b.chosen?.id).toBe('9101');
  });

  it('Segunda División da Espanha sem confundir com a da RFEF', async () => {
    const r = await discoverLeague(fake(), catalogEntry('laliga-hypermotion')!, { season: 2024 });
    expect(r.chosen?.id).toBe('9201');
  });

  it('sem candidato ou com --id fora da lista: não escolhe', async () => {
    const r = await discoverLeague(fake(), catalogEntry('carioca')!, { season: 2024 });
    expect(r.chosen).toBeNull();
    expect(r.problem).toMatch(/nenhuma/);
    const f = await discoverLeague(fake(), catalogEntry('serie-b')!, {
      season: 2024,
      forceId: '1',
    });
    expect(f.chosen).toBeNull();
  });

  it('dois candidatos igualmente justos = ambíguo', () => {
    const c = leagueCandidates(
      [{ league: { id: 1, name: 'Serie C' } }, { league: { id: 2, name: 'Serie C' } }],
      catalogEntry('serie-c')!,
      2024,
    );
    expect(pickCandidate(c)).toBeNull();
  });

  it('--country e --name acham a entrada; gravar não mexe nas outras', () => {
    expect(entryFor('Brazil', 'Serie B')?.slug).toBe('serie-b');
    expect(entryFor('England', 'League One')?.slug).toBe('league-one');
    expect(entryFor('USA', 'Major League Soccer')?.slug).toBe('mls');
    const ids = readLeagueIds();
    const next = withLeagueId(ids, 'mls', '9301', 'teste');
    expect(next.mls).toEqual({ apiFootball: '9301', verified: true, source: 'teste' });
    expect(next.brasileirao).toEqual(ids.brasileirao);
  });
});

describe('orçamento e custo da importação', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('o cliente para antes de passar do orçamento (o cache não conta)', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ errors: [], response: [1] })));
    vi.stubGlobal('fetch', fetch);
    const cacheDir = mkdtempSync(join(tmpdir(), 'pf-cache-'));
    const client = new ApiFootballClient({
      key: 'x',
      cacheDir,
      preferCache: true,
      minIntervalMs: 0,
      maxCalls: 2,
    });
    await client.get('/a', { n: '1' });
    await client.get('/a', { n: '2' });
    await client.get('/a', { n: '1' }); // do cache
    await expect(client.get('/a', { n: '3' })).rejects.toBeInstanceOf(BudgetExceededError);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('para quando a API diz que a cota do dia acabou (cabeçalho ou 429)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ errors: [], response: [] }), {
            headers: { 'x-ratelimit-requests-remaining': '0' },
          }),
      ),
    );
    const client = new ApiFootballClient({ key: 'x', minIntervalMs: 0 });
    await client.get('/a', {});
    await expect(client.get('/b', {})).rejects.toMatchObject({ reason: 'daily' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 429 })),
    );
    await expect(
      new ApiFootballClient({ key: 'x', minIntervalMs: 0 }).get('/c', {}),
    ).rejects.toMatchObject({
      reason: 'daily',
    });
  });

  it('estimativa: times + partidas + grupos + detalhes + líderes', () => {
    expect(estimateCalls({ details: 40, standings: false })).toBe(44);
    expect(estimateCalls({ details: 40, standings: true })).toBe(45);
    expect(estimateCalls({ details: 40, standings: false, finished: 12 })).toBe(16);
    expect(estimateCalls({ details: 40, standings: false, firstRun: true })).toBe(45);
    expect(needsStandingsCall(false, 'membership')).toBe(true);
    expect(needsStandingsCall(false, undefined)).toBe(false);
  });

  it('fila: Série B, Champions e Championship primeiro; cabe em poucos dias de cota', () => {
    const q = queueEntries();
    expect(q.slice(0, 3).map((e) => e.entry.slug)).toEqual([
      'serie-b',
      'champions-league',
      'championship',
    ]);
    expect(q.every((e) => e.entry.phase === 2)).toBe(true);
    expect(q.find((e) => e.entry.slug === 'mls')?.standings).toBe(true);
    expect(quotaDays(q)).toBeLessThanOrEqual(7);
    expect(queueEntries({ only: ['mls'] }).map((e) => e.entry.slug)).toEqual(['mls']);
  });
});
