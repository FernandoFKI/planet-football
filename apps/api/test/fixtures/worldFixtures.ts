/**
 * Dados DE TESTE para a etapa "Mundo": uma liga com as regras da Bundesliga
 * (18 clubes, playoff de rebaixamento fora da tabela) e uma copa com as regras
 * da Libertadores (2 grupos, semifinal e final). Clubes e placares são inventados
 * e têm "Teste" no nome; as cidades são reais (para cair nas regiões do globo).
 *
 * Usado só pelos testes com banco local (test/world.test.ts) e pelo seed do e2e
 * (e2e/seed-world.ts). Nunca vai para o banco real.
 */
import type { PlanetCompetition, PlanetMatch, PlanetTeam } from '../../src/domain/models';
import type { PlanetGroupEntry } from '../../src/ingestion/groups';
import { roundLabel } from '../../src/domain/rounds';

/** Gerador determinístico (mesmos placares a cada execução). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const GB_CITIES = [
  'London',
  'Manchester',
  'Liverpool',
  'Birmingham',
  'Newcastle upon Tyne',
  'Leeds',
  'Sheffield',
  'Bristol',
  'Nottingham',
  'Leicester',
  'Southampton',
  'Norwich',
  'Glasgow',
  'Edinburgh',
  'Cardiff',
  'Swansea',
  'Belfast',
  'Brighton',
];

function team(prefix: string, i: number, city: string, country: string): PlanetTeam {
  return {
    externalId: `${prefix}-${i}`,
    name: `Clube Teste ${city.split(',')[0]}`,
    code: null,
    logoUrl: null,
    countryName: country,
    venue: {
      externalId: `${prefix}-v${i}`,
      name: `Estádio Teste ${city.split(',')[0]}`,
      city,
      capacity: 20_000 + i * 1500,
    },
  };
}

const score = (r: () => number) => {
  const g = () => Math.min(5, Math.floor(-Math.log(1 - r()) * 1.3));
  return [g(), g()] as const;
};

function match(
  comp: PlanetCompetition,
  season: string,
  id: string,
  round: string,
  home: PlanetTeam,
  away: PlanetTeam,
  at: Date,
  result: readonly [number, number] | null,
  penalties: readonly [number, number] | null = null,
): PlanetMatch {
  return {
    externalId: id,
    competition: comp,
    season,
    round: roundLabel(round),
    home: { ...home, venue: null },
    away: { ...away, venue: null },
    venue: home.venue,
    status: result ? 'FINISHED' : 'SCHEDULED',
    providerStatus: result ? (penalties ? 'PEN' : 'FT') : 'NS',
    currentPeriod: null,
    minute: result ? 90 : null,
    extraMinute: null,
    homeScore: result?.[0] ?? null,
    awayScore: result?.[1] ?? null,
    homePenalties: penalties?.[0] ?? null,
    awayPenalties: penalties?.[1] ?? null,
    scheduledAtUtc: at,
    startedAtUtc: result ? at : null,
  };
}

/** Rodízio (método do círculo): n-1 rodadas de n/2 jogos; o returno inverte o mando. */
function roundRobin<T>(list: T[]): [T, T][][] {
  const arr = [...list];
  const rounds: [T, T][][] = [];
  for (let r = 0; r < arr.length - 1; r++) {
    const games: [T, T][] = [];
    for (let i = 0; i < arr.length / 2; i++) {
      const a = arr[i];
      const b = arr[arr.length - 1 - i];
      games.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(games);
    arr.splice(1, 0, arr.pop()!);
  }
  return [...rounds, ...rounds.map((g) => g.map(([a, b]) => [b, a] as [T, T]))];
}

export interface WorldFixtures {
  teams: PlanetTeam[];
  league: { competition: PlanetCompetition; season: string; matches: PlanetMatch[] };
  cup: {
    competition: PlanetCompetition;
    season: string;
    matches: PlanetMatch[];
    groups: PlanetGroupEntry[];
  };
}

/**
 * @param provider provedor gravado (o seed do e2e usa "api-football" com os IDs
 *   78 e 13 para valerem as regras do catálogo; o teste de banco usa outro).
 * @param ids IDs externos das competições.
 */
export function worldFixtures(
  provider: string,
  ids = { league: '78', cup: '13' },
  /** Partidas da liga ainda por jogar no fim (para o confronto direto). */
  pendingLast = 0,
): WorldFixtures {
  const r = rng(2024);
  const p = provider.replace(/[^a-z0-9]/gi, '');

  // ---------- liga: 18 clubes em cidades do Reino Unido ----------
  const leagueTeams = GB_CITIES.map((c, i) => team(`${p}L`, i + 1, c, 'England'));
  const league: PlanetCompetition = {
    externalId: ids.league,
    name: 'Liga de teste (regras da Bundesliga)',
    countryName: 'England',
    logoUrl: null,
    type: 'LEAGUE',
  };
  const start = Date.UTC(2024, 7, 23, 18, 30);
  const leagueMatches: PlanetMatch[] = [];
  const rounds = roundRobin(leagueTeams);
  rounds.forEach((games, ri) => {
    games.forEach(([h, a], gi) => {
      const at = new Date(start + ri * 7 * 86_400_000 + gi * 2 * 3_600_000);
      const pending = ri === rounds.length - 1 && gi >= games.length - pendingLast;
      leagueMatches.push(
        match(
          league,
          '2024',
          `${p}LM${ri + 1}-${gi + 1}`,
          `Regular Season - ${ri + 1}`,
          h,
          a,
          at,
          pending ? null : score(r),
        ),
      );
    });
  });
  // playoff de rebaixamento: 16º x time da segunda divisão (fora da tabela)
  const visitor = team(`${p}L`, 99, 'Coventry', 'England');
  const playoffAt = start + rounds.length * 7 * 86_400_000;
  leagueMatches.push(
    match(
      league,
      '2024',
      `${p}LP1`,
      'Relegation Round',
      visitor,
      leagueTeams[15],
      new Date(playoffAt),
      [1, 1],
    ),
    match(
      league,
      '2024',
      `${p}LP2`,
      'Relegation Round',
      leagueTeams[15],
      visitor,
      new Date(playoffAt + 4 * 86_400_000),
      [2, 1],
    ),
  );

  // ---------- copa: 8 clubes (Brasil e Argentina), 2 grupos, semifinal e final ----------
  const BR = [
    'Rio de Janeiro, Rio de Janeiro',
    'São Paulo, São Paulo',
    'Porto Alegre, Rio Grande do Sul',
    'Belo Horizonte, Minas Gerais',
  ];
  const AR = ['Buenos Aires', 'Rosario', 'Córdoba', 'La Plata'];
  const cupTeams = [
    ...BR.map((c, i) => team(`${p}C`, i + 1, c, 'Brazil')),
    ...AR.map((c, i) => team(`${p}C`, i + 5, c, 'Argentina')),
  ];
  const cup: PlanetCompetition = {
    externalId: ids.cup,
    name: 'Copa de teste (regras da Libertadores)',
    countryName: 'World',
    logoUrl: null,
    type: 'INTERNATIONAL',
  };
  const cupStart = Date.UTC(2024, 3, 2, 23, 0);
  const cupMatches: PlanetMatch[] = [];
  const groupA = [cupTeams[0], cupTeams[4], cupTeams[1], cupTeams[5]];
  const groupB = [cupTeams[2], cupTeams[6], cupTeams[3], cupTeams[7]];
  for (const [gi, g] of [groupA, groupB].entries()) {
    roundRobin(g).forEach((games, ri) =>
      games.forEach(([h, a], k) =>
        cupMatches.push(
          match(
            cup,
            '2024',
            `${p}CG${gi}-${ri}-${k}`,
            `Group Stage - ${ri + 1}`,
            h,
            a,
            new Date(cupStart + ri * 7 * 86_400_000 + gi * 86_400_000 + k * 7_200_000),
            score(r),
          ),
        ),
      ),
    );
  }
  // semifinais (ida e volta) e final em jogo único, entre clubes fixos (dados de teste)
  const day = (n: number) => new Date(Date.UTC(2024, 8, 20 + n, 23, 0));
  cupMatches.push(
    match(cup, '2024', `${p}CS1a`, 'Semi-finals', groupB[1], groupA[0], day(0), [1, 0]),
    match(cup, '2024', `${p}CS1b`, 'Semi-finals', groupA[0], groupB[1], day(7), [2, 1], [4, 2]),
    match(cup, '2024', `${p}CS2a`, 'Semi-finals', groupA[1], groupB[0], day(1), [0, 0]),
    match(cup, '2024', `${p}CS2b`, 'Semi-finals', groupB[0], groupA[1], day(8), [1, 2]),
    match(cup, '2024', `${p}CF`, 'Final', groupA[0], groupA[1], day(40), [3, 1]),
  );
  const groups: PlanetGroupEntry[] = [
    ...groupA.map((t) => ({ teamExternalId: t.externalId, group: 'Grupo A' })),
    ...groupB.map((t) => ({ teamExternalId: t.externalId, group: 'Grupo B' })),
  ];

  return {
    teams: [...leagueTeams, visitor, ...cupTeams],
    league: { competition: league, season: '2024', matches: leagueMatches },
    cup: { competition: cup, season: '2024', matches: cupMatches, groups },
  };
}
