/**
 * Dados DE TESTE da etapa "Mundo — fase 2": uma competição pequena de cada formato
 * novo (fase de liga da Champions, conferências e melhor de 3 da MLS, grupos por
 * pertença do Paulistão, primeira fase da Copa do Brasil, segunda fase da Série C).
 * Clubes e placares inventados, com "Teste" no nome. Os nomes das competições são
 * os do provedor, para o catálogo reconhecer as regras.
 *
 * Usado pelos testes com banco local (test/mundo2.db.test.ts) e pelo seed do e2e.
 * Nunca vai para o banco real.
 */
import type { PlanetCompetition, PlanetMatch, PlanetTeam } from '../../src/domain/models';
import type { PlanetGroupEntry } from '../../src/ingestion/groups';
import { roundLabel } from '../../src/domain/rounds';

export interface CompFixture {
  competition: PlanetCompetition;
  season: string;
  matches: PlanetMatch[];
  groups: PlanetGroupEntry[];
}

export interface Mundo2Fixtures {
  teams: PlanetTeam[];
  champions: CompFixture;
  mls: CompFixture;
  paulistao: CompFixture;
  copaDoBrasil: CompFixture;
  serieC: CompFixture;
}

function team(prefix: string, i: number, city: string, country: string): PlanetTeam {
  return {
    externalId: `${prefix}-${i}`,
    name: `Clube Teste ${prefix} ${i}`,
    code: null,
    logoUrl: null,
    countryName: country,
    venue: {
      externalId: `${prefix}-v${i}`,
      name: `Estádio Teste ${prefix} ${i}`,
      city,
      capacity: 30_000,
    },
  };
}

function match(
  comp: PlanetCompetition,
  id: string,
  round: string,
  home: PlanetTeam,
  away: PlanetTeam,
  at: number,
  result: readonly [number, number] | null,
  penalties: readonly [number, number] | null = null,
): PlanetMatch {
  return {
    externalId: id,
    competition: comp,
    season: '2024',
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
    scheduledAtUtc: new Date(at),
    startedAtUtc: result ? new Date(at) : null,
  };
}

/** Rodízio (método do círculo) em turno único. */
function rounds<T>(list: T[]): [T, T][][] {
  const arr = [...list];
  const out: [T, T][][] = [];
  for (let r = 0; r < arr.length - 1; r++) {
    const games: [T, T][] = [];
    for (let i = 0; i < arr.length / 2; i++) {
      const a = arr[i];
      const b = arr[arr.length - 1 - i];
      games.push(r % 2 ? [b, a] : [a, b]);
    }
    out.push(games);
    arr.splice(1, 0, arr.pop()!);
  }
  return out;
}

/** Placar determinístico (mesmo resultado a cada execução). */
const score = (a: number, b: number) => [(a * 7 + b * 3) % 4, (a * 5 + b * 11) % 3] as const;
const DAY = 86_400_000;

/**
 * @param prefix prefixo dos ids externos (o teste de banco e o e2e usam outros)
 * @param ids ID externo de cada competição (no e2e, os do catálogo quando houver)
 */
export function mundo2Fixtures(
  prefix: string,
  ids = {
    champions: `${prefix}-ucl`,
    mls: `${prefix}-mls`,
    paulistao: `${prefix}-sp`,
    copaDoBrasil: `${prefix}-cdb`,
    serieC: `${prefix}-sc`,
  },
): Mundo2Fixtures {
  const teams: PlanetTeam[] = [];
  const add = <T extends PlanetTeam>(list: T[]) => (teams.push(...list), list);

  // ─── Champions: 12 clubes, 4 rodadas da fase de liga, playoff e final ───
  const uclCountries: [string, string][] = [
    ['London', 'England'],
    ['Manchester', 'England'],
    ['Madrid', 'Spain'],
    ['Barcelona', 'Spain'],
    ['Munich', 'Germany'],
    ['Dortmund', 'Germany'],
    ['Paris', 'France'],
    ['Milan', 'Italy'],
    ['Turin', 'Italy'],
    ['Lisbon', 'Portugal'],
    ['Amsterdam', 'Netherlands'],
    ['Glasgow', 'Scotland'],
  ];
  const ucl = add(uclCountries.map(([c, k], i) => team(`${prefix}U`, i + 1, c, k)));
  const champions: PlanetCompetition = {
    externalId: ids.champions,
    name: 'UEFA Champions League',
    countryName: 'World',
    logoUrl: null,
    type: 'INTERNATIONAL',
  };
  const t0 = Date.UTC(2024, 8, 17, 19, 0);
  const uclMatches: PlanetMatch[] = [];
  rounds(ucl)
    .slice(0, 4)
    .forEach((games, r) =>
      games.forEach(([h, a], g) =>
        uclMatches.push(
          match(
            champions,
            `${prefix}U${r}-${g}`,
            `League Stage - ${r + 1}`,
            h,
            a,
            t0 + r * 14 * DAY + g * 3_600_000,
            score(r + g, g),
          ),
        ),
      ),
    );
  uclMatches.push(
    match(
      champions,
      `${prefix}UP1`,
      'Knockout Round Play-offs',
      ucl[8],
      ucl[9],
      t0 + 150 * DAY,
      [1, 0],
    ),
    match(
      champions,
      `${prefix}UP2`,
      'Knockout Round Play-offs',
      ucl[9],
      ucl[8],
      t0 + 157 * DAY,
      [2, 2],
    ),
    match(champions, `${prefix}UF`, 'Final', ucl[0], ucl[2], t0 + 250 * DAY, [2, 1]),
  );

  // ─── MLS: 6 clubes (3 por conferência), turno único e uma série melhor de 3 ───
  const mlsCities: [string, string][] = [
    ['Atlanta, Georgia', 'USA'],
    ['Toronto, Ontario', 'Canada'],
    ['Miami, Florida', 'USA'],
    ['Los Angeles, California', 'USA'],
    ['Seattle, Washington', 'USA'],
    ['Vancouver, British Columbia', 'Canada'],
  ];
  const mlsTeams = add(mlsCities.map(([c, k], i) => team(`${prefix}M`, i + 1, c, k)));
  const mls: PlanetCompetition = {
    externalId: ids.mls,
    name: 'Major League Soccer',
    countryName: 'USA',
    logoUrl: null,
    type: 'LEAGUE',
  };
  const m0 = Date.UTC(2024, 2, 2, 0, 30);
  const mlsMatches: PlanetMatch[] = [];
  rounds(mlsTeams).forEach((games, r) =>
    games.forEach(([h, a], g) =>
      mlsMatches.push(
        match(
          mls,
          `${prefix}M${r}-${g}`,
          `Regular Season - ${r + 1}`,
          h,
          a,
          m0 + r * 7 * DAY + g * 3_600_000,
          score(r, g + 1),
        ),
      ),
    ),
  );
  // 1ª rodada dos playoffs: 1 vence, perde nos pênaltis (empate) e vence de novo
  const [s1, s2] = [mlsTeams[0], mlsTeams[2]];
  mlsMatches.push(
    match(mls, `${prefix}MR1`, 'Round One', s1, s2, m0 + 230 * DAY, [2, 0]),
    match(mls, `${prefix}MR2`, 'Round One', s2, s1, m0 + 234 * DAY, [1, 1], [5, 4]),
    match(mls, `${prefix}MR3`, 'Round One', s1, s2, m0 + 238 * DAY, [1, 0]),
  );
  const mlsGroups: PlanetGroupEntry[] = mlsTeams.map((t, i) => ({
    teamExternalId: t.externalId,
    group: i < 3 ? 'Conferência Leste' : 'Conferência Oeste',
  }));

  // ─── Paulistão: 8 clubes em 2 grupos; cada um joga contra os 4 do outro grupo ───
  const sp = add(
    [
      'São Paulo, São Paulo',
      'Santos, São Paulo',
      'Campinas, São Paulo',
      'Sorocaba, São Paulo',
      'Ribeirão Preto, São Paulo',
      'Bragança Paulista, São Paulo',
      'Mirassol, São Paulo',
      'Barueri, São Paulo',
    ].map((c, i) => team(`${prefix}P`, i + 1, c, 'Brazil')),
  );
  const paulistao: PlanetCompetition = {
    externalId: ids.paulistao,
    name: 'Paulista - A1',
    countryName: 'Brazil',
    logoUrl: null,
    type: 'LEAGUE',
  };
  const p0 = Date.UTC(2024, 0, 20, 22, 0);
  const groupA = sp.slice(0, 4);
  const groupB = sp.slice(4);
  const spMatches: PlanetMatch[] = [];
  for (let r = 0; r < 4; r++)
    groupA.forEach((a, i) => {
      const b = groupB[(i + r) % 4];
      const [h, v] = r % 2 ? [b, a] : [a, b];
      spMatches.push(
        match(
          paulistao,
          `${prefix}P${r}-${i}`,
          `Regular Season - ${r + 1}`,
          h,
          v,
          p0 + r * 4 * DAY + i * 3_600_000,
          score(r, i),
        ),
      );
    });
  spMatches.push(
    match(paulistao, `${prefix}PF1`, 'Final', groupA[0], groupB[0], p0 + 70 * DAY, [1, 1]),
    match(paulistao, `${prefix}PF2`, 'Final', groupB[0], groupA[0], p0 + 77 * DAY, [0, 0], [3, 4]),
  );
  const spGroups: PlanetGroupEntry[] = sp.map((t, i) => ({
    teamExternalId: t.externalId,
    group: i < 4 ? 'Grupo A' : 'Grupo B',
  }));

  // ─── Copa do Brasil: 1ª fase (empate classifica o visitante), 2ª fase e oitavas ───
  const cdbTeams = add(
    [
      'Rio de Janeiro, Rio de Janeiro',
      'Belo Horizonte, Minas Gerais',
      'Porto Alegre, Rio Grande do Sul',
      'Recife, Pernambuco',
      'Salvador, Bahia',
      'Fortaleza, Ceará',
    ].map((c, i) => team(`${prefix}C`, i + 1, c, 'Brazil')),
  );
  const copa: PlanetCompetition = {
    externalId: ids.copaDoBrasil,
    name: 'Copa Do Brasil',
    countryName: 'Brazil',
    logoUrl: null,
    type: 'CUP',
  };
  const c0 = Date.UTC(2024, 1, 21, 23, 0);
  const [c1, c2, c3, c4, c5, c6] = cdbTeams;
  const cdbMatches = [
    match(copa, `${prefix}C1`, '1st Round', c4, c1, c0, [1, 1]),
    match(copa, `${prefix}C2`, '1st Round', c5, c2, c0 + 3_600_000, [2, 0]),
    match(copa, `${prefix}C3`, '2nd Round', c3, c1, c0 + 14 * DAY, [0, 0], [4, 5]),
    match(copa, `${prefix}C4`, 'Round of 16', c1, c6, c0 + 100 * DAY, [1, 0]),
    match(copa, `${prefix}C5`, 'Round of 16', c6, c1, c0 + 107 * DAY, [2, 1], [3, 1]),
  ];

  // ─── Série C: 8 clubes em turno único, 2 grupos de 4 (ida e volta) e final ───
  const sc = add(
    [
      'Natal, Rio Grande do Norte',
      'João Pessoa, Paraíba',
      'Maceió, Alagoas',
      'Aracaju, Sergipe',
      'Teresina, Piauí',
      'São Luís, Maranhão',
      'Belém, Pará',
      'Manaus, Amazonas',
    ].map((c, i) => team(`${prefix}S`, i + 1, c, 'Brazil')),
  );
  const serieC: PlanetCompetition = {
    externalId: ids.serieC,
    name: 'Serie C',
    countryName: 'Brazil',
    logoUrl: null,
    type: 'LEAGUE',
  };
  const sc0 = Date.UTC(2024, 3, 13, 22, 0);
  const scMatches: PlanetMatch[] = [];
  rounds(sc).forEach((games, r) =>
    games.forEach(([h, a], g) =>
      scMatches.push(
        match(
          serieC,
          `${prefix}S${r}-${g}`,
          `Regular Season - ${r + 1}`,
          h,
          a,
          sc0 + r * 7 * DAY + g * 3_600_000,
          score(r + 1, g),
        ),
      ),
    ),
  );
  const g1 = [sc[0], sc[3], sc[4], sc[7]];
  const g2 = [sc[1], sc[2], sc[5], sc[6]];
  [g1, g2].forEach((grp, gi) => {
    const once = rounds(grp);
    [
      ...once,
      ...once.map((games) => games.map(([a, b]) => [b, a] as [PlanetTeam, PlanetTeam])),
    ].forEach((games, r) =>
      games.forEach(([h, a], k) =>
        scMatches.push(
          match(
            serieC,
            `${prefix}S2-${gi}-${r}-${k}`,
            `2nd Phase - ${r + 1}`,
            h,
            a,
            sc0 + 80 * DAY + r * 7 * DAY + gi * DAY + k * 3_600_000,
            score(r, k + gi),
          ),
        ),
      ),
    );
  });
  scMatches.push(
    match(serieC, `${prefix}SF1`, 'Final', g1[0], g2[0], sc0 + 140 * DAY, [1, 0]),
    match(serieC, `${prefix}SF2`, 'Final', g2[0], g1[0], sc0 + 147 * DAY, [1, 1]),
  );
  const scGroups: PlanetGroupEntry[] = [
    ...g1.map((t) => ({ teamExternalId: t.externalId, group: 'Grupo B' })),
    ...g2.map((t) => ({ teamExternalId: t.externalId, group: 'Grupo C' })),
  ];

  const comp = (
    competition: PlanetCompetition,
    matches: PlanetMatch[],
    groups: PlanetGroupEntry[] = [],
  ) => ({
    competition,
    season: '2024',
    matches,
    groups,
  });
  return {
    teams,
    champions: comp(champions, uclMatches),
    mls: comp(mls, mlsMatches, mlsGroups),
    paulistao: comp(paulistao, spMatches, spGroups),
    copaDoBrasil: comp(copa, cdbMatches),
    serieC: comp(serieC, scMatches, scGroups),
  };
}
