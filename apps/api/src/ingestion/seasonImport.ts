/**
 * Importação de uma temporada (o corpo do `import:season`, reaproveitado pela
 * fila `import:queue` e pelos testes que medem o custo em chamadas).
 *
 * Passos e custo no plano gratuito (o que está em replays/raw/cache custa 0):
 *   1. clubes e estádios           GET /teams               1
 *   2. partidas                    GET /fixtures            1
 *   3. grupos ou conferências      GET /standings           1, só se a competição tem
 *   4. detalhes das encerradas     GET /fixtures?id=        1 por partida (até `details`)
 *   5. artilharia e assistências   GET /players/top*        2 (+ fichas conferidas, 0 a ~6)
 * Na primeira importação da máquina, o provedor ainda testa o lote `ids` (1 a mais).
 *
 * Com orçamento (`client.maxCalls`) ou sem cota no dia, para antes da chamada que
 * passaria do limite e devolve `stoppedBy`. É idempotente: rodar de novo usa o
 * cache e só busca os detalhes que faltam.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import { roundStage, unknownRounds } from '../domain/rounds';
import { resolveCompetition } from '../integrations/catalog/competitions';
import {
  BudgetExceededError,
  type ApiFootballClient,
} from '../integrations/providers/api-football/client';
import { ApiFootballProvider } from '../integrations/providers/api-football/provider';
import { importGroups } from './groups';
import { importLeaders } from './leaders';
import { IngestionWriter } from './writer';

export interface SeasonImportOptions {
  league: string;
  season: string;
  /** Partidas encerradas com detalhes (as mais recentes primeiro). */
  details: number | 'all';
  /** Arquivo que marca "o plano não aceita lote" (não gasta chamada testando de novo). */
  noBatchFlag?: string;
  log?: (m: string) => void;
}

export interface SeasonImportResult {
  competitionId: number | null;
  /** null: terminou; senão, parou por orçamento ou pela cota do dia. */
  stoppedBy: 'budget' | 'daily' | null;
  clubs: number;
  matches: number;
  /** Detalhes gravados agora. */
  snapshots: number;
  /** Partidas encerradas (dentro do pedido) ainda sem detalhes. */
  pendingDetails: number;
  homeChanges: string[];
  groupsLine: string;
  unknownRounds: string[];
  unmatched: string[];
  warnings: string[];
}

/** Precisa de /standings: grupos com nome oficial ou conferências/grupos por pertença. */
export const needsStandingsCall = (hasGroupStage: boolean, groupMode?: 'played' | 'membership') =>
  hasGroupStage || groupMode === 'membership';

export async function importSeason(
  db: Db,
  client: ApiFootballClient,
  opts: SeasonImportOptions,
): Promise<SeasonImportResult> {
  const log = opts.log ?? (() => {});
  const warnings: string[] = [];
  const provider = new ApiFootballProvider(client, (w) => warnings.push(w), {
    batch: !(opts.noBatchFlag && existsSync(opts.noBatchFlag)),
  });
  const writer = new IngestionWriter(db, provider.name);
  const result: SeasonImportResult = {
    competitionId: null,
    stoppedBy: null,
    clubs: 0,
    matches: 0,
    snapshots: 0,
    pendingDetails: 0,
    homeChanges: [],
    groupsLine: 'sem fase de grupos',
    unknownRounds: [],
    unmatched: [],
    warnings,
  };
  const finish = () => {
    result.unmatched = [...new Set(writer.stats.unmatched)];
    result.warnings = [...new Set([...writer.stats.warnings, ...warnings])];
    result.snapshots = writer.stats.snapshots;
    return result;
  };

  try {
    // 1. Times e estádios
    const teams = await provider.getSeasonTeams(opts.league, opts.season);
    for (const team of teams) await writer.club(team);
    result.clubs = teams.length;
    log(`  → ${teams.length} clubes`);

    // 2. Partidas da temporada
    const fixtures = await provider.getSeasonFixtures(opts.league, opts.season);
    if (!fixtures.length) throw new Error('A API não devolveu partidas para essa liga/temporada.');
    const ids = await writer.matches(fixtures);
    result.matches = fixtures.length;
    result.unknownRounds = unknownRounds(fixtures.map((f) => f.round));
    log(`  → ${fixtures.length} partidas`);

    const competitionId = await writer.competition(fixtures[0].competition);
    result.competitionId = competitionId;
    await db
      .update(t.competitions)
      .set({ isMonitored: true })
      .where(eq(t.competitions.id, competitionId));
    // primeira e última partida da temporada: o site mostra "2024/25" quando atravessa o ano
    await db.execute(sql`
      update seasons s
      join (
        select season_id, date(min(scheduled_at_utc)) first_day, date(max(scheduled_at_utc)) last_day
        from matches where competition_id = ${competitionId} group by season_id
      ) m on m.season_id = s.id
      set s.start_date = m.first_day, s.end_date = m.last_day`);

    // estádio de cada clube na temporada (o /teams traz o de hoje, que pode ser outro)
    const [{ seasonId }] = await db
      .select({ seasonId: t.seasons.id })
      .from(t.seasons)
      .where(and(eq(t.seasons.competitionId, competitionId), eq(t.seasons.name, opts.season)));
    // só em liga: numa copa são poucos jogos em casa (e o clube pode mandar em outro estádio)
    if (fixtures[0].competition.type === 'LEAGUE')
      result.homeChanges = await writer.seasonHomeStadiums(seasonId);

    // 3. Grupos (Libertadores, Série C) ou conferências/grupos por pertença (MLS, Paulistão)
    const { rules } = resolveCompetition(
      {
        provider: provider.name,
        externalId: opts.league,
        name: fixtures[0].competition.name,
        countryName: fixtures[0].competition.countryName,
      },
      opts.season,
    );
    const hasGroupStage = fixtures.some((f) => roundStage(f.round) === 'GROUP');
    if (needsStandingsCall(hasGroupStage, rules.groups?.mode)) {
      const n = await importGroups(db, client, opts.league, opts.season).catch((e) => {
        if (e instanceof BudgetExceededError) throw e;
        warnings.push(`grupos: ${e instanceof Error ? e.message : e}`);
        return 0;
      });
      result.groupsLine = n
        ? `${n} clubes com ${rules.groups?.label?.toLowerCase() ?? 'grupo'}`
        : 'sem nomes (o site mostra Grupo 1, 2…)';
    }

    // 4. Detalhes das partidas encerradas mais recentes que ainda não têm eventos
    const finished = fixtures
      .filter((f) => f.status === 'FINISHED')
      .sort((a, b) => b.scheduledAtUtc.getTime() - a.scheduledAtUtc.getTime());
    const matchIds = finished.map((f) => ids.get(f.externalId)!).filter(Boolean);
    const withEvents = new Set(
      matchIds.length
        ? (
            await db
              .select({ matchId: t.matchEvents.matchId })
              .from(t.matchEvents)
              .where(inArray(t.matchEvents.matchId, matchIds))
              .groupBy(t.matchEvents.matchId)
          ).map((r) => r.matchId)
        : [],
    );
    // o pedido conta a partir das mais recentes: as que já têm detalhes também ocupam vaga
    const wanted = opts.details === 'all' ? finished : finished.slice(0, opts.details);
    const toFetch = wanted
      .filter((f) => !withEvents.has(ids.get(f.externalId)!))
      .map((f) => f.externalId);
    result.pendingDetails = toFetch.length;

    if (toFetch.length) {
      log(
        `\n  Detalhes de ${toFetch.length} partidas (no plano gratuito, 1 chamada por partida, ~6 s cada)…`,
      );
      const results = await provider.getFixtureSnapshots(toFetch);
      if (!provider.batchAllowed && opts.noBatchFlag)
        writeFileSync(opts.noBatchFlag, 'plano sem o parâmetro ids\n');
      let budget: BudgetExceededError | null = null;
      for (const r of results) {
        if (r.ok) await writer.snapshot(r.snapshot);
        else if (r.budget)
          budget = new BudgetExceededError(/dia/.test(r.reason) ? 'daily' : 'budget');
        else warnings.push(`partida ${r.externalId}: ${r.reason}`);
      }
      result.pendingDetails = toFetch.length - writer.stats.snapshots;
      if (budget) throw budget;
    }

    // 5. Artilharia e assistências oficiais (2 chamadas; do cache quando já buscadas)
    log('\n  Artilharia e assistências oficiais…');
    await importLeaders(db, client, opts.league, opts.season, log).catch((e) => {
      if (e instanceof BudgetExceededError) throw e;
      warnings.push(`líderes: ${e instanceof Error ? e.message : e}`);
    });
  } catch (e) {
    if (!(e instanceof BudgetExceededError)) throw e;
    result.stoppedBy = e.reason;
  }
  return finish();
}

/**
 * Chamadas que uma importação completa gasta, sem nada no cache (plano gratuito,
 * 1 partida por chamada). `finished` limita os detalhes quando a temporada tem
 * menos partidas encerradas que o pedido. Fichas conferidas dos líderes (0 a ~6)
 * ficam de fora: dependem dos dados.
 */
export function estimateCalls(opts: {
  details: number;
  finished?: number;
  standings: boolean;
  /** Primeira vez na máquina: o provedor testa o lote `ids` (1 chamada recusada). */
  firstRun?: boolean;
}) {
  const details = Math.min(opts.details, opts.finished ?? opts.details);
  return 1 + 1 + (opts.standings ? 1 : 0) + details + 2 + (opts.firstRun && details > 1 ? 1 : 0);
}

/**
 * Situação de uma temporada já gravada (sem chamar a API): quantas encerradas,
 * quantas das `details` mais recentes já têm detalhes e se há lista de líderes.
 * A fila (`import:queue`) pula o que estiver completo.
 */
export async function importProgress(
  db: Db,
  league: string,
  season: string,
  details: number,
  provider = 'api-football',
) {
  const [s] = await db
    .select({ id: t.seasons.id })
    .from(t.seasons)
    .innerJoin(t.competitions, eq(t.competitions.id, t.seasons.competitionId))
    .where(
      and(
        eq(t.competitions.provider, provider),
        eq(t.competitions.externalId, league),
        eq(t.seasons.name, season),
      ),
    );
  if (!s) return { imported: false, finished: 0, withDetails: 0, leaders: false, complete: false };
  const recent = await db
    .select({ id: t.matches.id })
    .from(t.matches)
    .where(and(eq(t.matches.seasonId, s.id), eq(t.matches.status, 'FINISHED')))
    .orderBy(sql`${t.matches.scheduledAtUtc} desc`);
  const wanted = recent.slice(0, details).map((m) => m.id);
  const withDetails = wanted.length
    ? (
        await db
          .selectDistinct({ matchId: t.matchEvents.matchId })
          .from(t.matchEvents)
          .where(inArray(t.matchEvents.matchId, wanted))
      ).length
    : 0;
  const [leader] = await db
    .select({ id: t.seasonLeaders.id })
    .from(t.seasonLeaders)
    .where(eq(t.seasonLeaders.seasonId, s.id))
    .limit(1);
  return {
    imported: true,
    finished: recent.length,
    withDetails,
    leaders: !!leader,
    complete: withDetails >= wanted.length && !!leader,
  };
}
