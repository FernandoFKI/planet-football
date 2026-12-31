/**
 * Dados dos minijogos: sempre partidas, estádios e jogadores reais da base.
 *
 * O sorteio é feito em memória sobre listas guardadas por 1 minuto (`memo`), e
 * não com ORDER BY RAND() a cada pedido: os minijogos são as rotas mais caras
 * da API, e o banco gratuito (TiDB) cobra por consulta. Os dados só mudam
 * quando uma temporada é importada, então 1 minuto de atraso não faz diferença.
 */
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { ClubSummaryDTO, DraftDTO, MatchSummaryDTO, StadiumQuizItemDTO } from '@pf/shared';
import type { Db } from '../db/client';
import { cities, clubs, clubStadiums, countries, lineups, matches, stadiums } from '../db/schema';
import { buildSquad } from '../services/squad';
import { LruTtl, memo, sample } from '../services/ttlCache';
import { club, clubColumns } from './mappers';
import { listMatchesByIds } from './match.repository';
import { clubSquadRows } from './player.repository';

/** Quanto tempo as listas de sorteio ficam guardadas. */
export const POOL_TTL_MS = 60_000;
/** Teto de cada lista (memória limitada mesmo com muitas temporadas importadas). */
const POOL_MAX = 5000;

const poolClears: (() => void)[] = [];

/** Uma lista guardada por banco (o servidor usa um só; os testes também). */
function pool<T>(load: (db: Db) => Promise<T>) {
  let byDb = new WeakMap<Db, () => Promise<T>>();
  poolClears.push(() => {
    byDb = new WeakMap();
  });
  return (db: Db) => {
    let get = byDb.get(db);
    if (!get) {
      get = memo(POOL_TTL_MS, () => load(db));
      byDb.set(db, get);
    }
    return get();
  };
}

const finishedMatchIds = pool(async (db) =>
  (
    await db
      .select({ id: matches.id })
      .from(matches)
      .where(and(eq(matches.status, 'FINISHED'), isNotNull(matches.homeScore)))
      .orderBy(desc(matches.id))
      .limit(POOL_MAX)
  ).map((r) => r.id),
);

/** Partidas encerradas com placar, ao acaso. */
export async function randomFinishedMatches(db: Db, count: number): Promise<MatchSummaryDTO[]> {
  const ids = sample(await finishedMatchIds(db), count);
  const list = await listMatchesByIds(db, ids);
  // mantém a ordem sorteada
  const order = new Map(ids.map((id, i) => [id, i]));
  return list.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}

const quizPool = pool(async (db) => {
  const withHome = await db
    .select({
      stadium: stadiums,
      // agregados: com ONLY_FULL_GROUP_BY (padrão no MySQL 8 e no TiDB) uma coluna
      // fora do GROUP BY dá erro; um estádio pode ter mais de um clube principal
      cityName: sql<string | null>`min(${cities.name})`,
      countryName: sql<string | null>`min(${countries.name})`,
      clubId: sql<number>`min(${clubStadiums.clubId})`.mapWith(Number),
    })
    .from(stadiums)
    .innerJoin(
      clubStadiums,
      and(eq(clubStadiums.stadiumId, stadiums.id), eq(clubStadiums.isPrimary, true)),
    )
    .leftJoin(cities, eq(cities.id, stadiums.cityId))
    .leftJoin(countries, eq(countries.id, cities.countryId))
    .groupBy(stadiums.id)
    .limit(POOL_MAX);
  // clubes com estádio: as alternativas erradas (e as certas, que também têm)
  const clubRows = await db
    .select(clubColumns(clubs))
    .from(clubs)
    .where(inArray(clubs.id, db.selectDistinct({ id: clubStadiums.clubId }).from(clubStadiums)))
    .limit(POOL_MAX);
  return { withHome, clubs: clubRows.map(club) };
});

/** Estádios com clube da casa, cada um com o certo e três outros clubes. */
export async function stadiumQuiz(db: Db, count: number): Promise<StadiumQuizItemDTO[]> {
  const data = await quizPool(db);
  const picked = sample(data.withHome, count);
  if (!picked.length) return [];

  const others = sample(data.clubs, count * 3 + 8);
  const byId = new Map<number, ClubSummaryDTO>(data.clubs.map((c) => [c.id, c]));
  const missing = picked.map((p) => p.clubId).filter((id) => !byId.has(id));
  if (missing.length) {
    const rows = await db
      .select(clubColumns(clubs))
      .from(clubs)
      .where(inArray(clubs.id, [...new Set(missing)]));
    for (const r of rows) byId.set(r.id, club(r));
  }

  return picked
    .filter((p) => byId.has(p.clubId))
    .map((p, i) => {
      const answer = byId.get(p.clubId)!;
      // três errados diferentes a cada pergunta (dando a volta na lista sorteada)
      const pool = others.filter((c) => c.id !== answer.id);
      const wrong = pool.length
        ? Array.from(
            { length: Math.min(3, pool.length) },
            (_, k) => pool[(i * 3 + k) % pool.length],
          )
        : [];
      // mistura o certo entre os errados (posição muda a cada pergunta)
      const options = [...wrong];
      options.splice((i * 7 + p.stadium.id) % (wrong.length + 1), 0, answer);
      return {
        stadium: {
          id: p.stadium.id,
          name: p.stadium.name,
          capacity: p.stadium.capacity,
          cityName: p.cityName,
          countryName: p.countryName,
          stadiumType: p.stadium.stadiumType,
          hasRoof: p.stadium.hasRoof,
        },
        colors: { primary: answer.primaryColor, secondary: answer.secondaryColor },
        answerId: answer.id,
        options,
      };
    });
}

const draftPool = pool(async (db) => {
  const withLineups = (
    await db
      .select({ clubId: lineups.teamId })
      .from(lineups)
      .groupBy(lineups.teamId)
      .limit(POOL_MAX)
  ).map((r) => r.clubId);

  // adversários: pontos por jogo nas partidas encerradas de cada clube
  const [table] = (await db.execute(sql`
    select c.id, count(*) games,
      sum(case
        when (m.home_team_id = c.id and m.home_score > m.away_score)
          or (m.away_team_id = c.id and m.away_score > m.home_score) then 3
        when m.home_score = m.away_score then 1 else 0 end) points
    from clubs c
    join matches m on (m.home_team_id = c.id or m.away_team_id = c.id)
    where m.status = 'FINISHED' and m.home_score is not null
    group by c.id
    limit ${POOL_MAX}`)) as unknown as [{ id: number; games: number; points: number }[]];
  const ids = [...new Set([...withLineups, ...table.map((r) => Number(r.id))])];
  const clubRows = ids.length
    ? await db.select(clubColumns(clubs)).from(clubs).where(inArray(clubs.id, ids))
    : [];
  return {
    withLineups,
    table: table.map((r) => ({
      id: Number(r.id),
      games: Number(r.games),
      points: Number(r.points),
    })),
    clubs: new Map(clubRows.map((c) => [c.id, club(c)])),
  };
});

/** Elencos já montados, por clube (os mesmos 5 clubes saem para muita gente). */
const squads = new LruTtl<number, Promise<DraftDTO['rounds'][number] | null>>(64, POOL_TTL_MS);

function squadRound(db: Db, clubId: number, summary: ClubSummaryDTO) {
  const cached = squads.get(clubId);
  if (cached) return cached;
  const job = clubSquadRows(db, clubId).then((rows) => {
    const players = buildSquad(rows.lineups, rows.events).filter((p) => p.appearances > 0);
    return players.length ? { club: summary, seasonLabel: rows.seasonLabel, players } : null;
  });
  squads.set(clubId, job);
  job.catch(() => squads.delete(clubId));
  return job;
}

/**
 * Sorteio de elenco: `rounds` clubes com escalações na base (pode repetir se a
 * base tiver poucos) e os jogadores de cada um, com os números da temporada.
 */
export async function draft(db: Db, rounds: number, opponents: number): Promise<DraftDTO> {
  const data = await draftPool(db);
  const ids = sample(
    data.withLineups.filter((id) => data.clubs.has(id)),
    rounds,
  );

  const draftRounds: DraftDTO['rounds'] = [];
  for (let i = 0; ids.length && i < rounds; i++) {
    const id = ids[i % ids.length];
    const round = await squadRound(db, id, data.clubs.get(id)!);
    if (round) draftRounds.push(round);
  }

  return {
    rounds: draftRounds,
    opponents: sample(
      data.table.filter((r) => data.clubs.has(r.id)),
      opponents,
    ).map((r) => ({
      club: data.clubs.get(r.id)!,
      pointsPerGame: r.games ? r.points / r.games : null,
    })),
  };
}

/** Só para testes: esquece as listas e os elencos guardados. */
export function resetMinigamePools() {
  poolClears.forEach((clear) => clear());
  squads.clear();
}
