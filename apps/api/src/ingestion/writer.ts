/**
 * Grava modelos internos no banco (ARCHITECTURE.md §8–§9).
 * Pensado para banco remoto: operações em lote e caches de id para
 * fazer poucas idas e voltas.
 */
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as t from '../db/schema';
import { fromValues, keepIfNull } from '../db/upsert';
import type {
  MatchSnapshot,
  PlanetCompetition,
  PlanetMatch,
  PlanetRef,
  PlanetTeam,
  PlanetVenue,
} from '../domain/models';
import { CLUB_OVERRIDES } from '../integrations/catalog/clubs';
import { STADIUM_OVERRIDES } from '../integrations/catalog/stadiums';
import { findMunicipality } from '../integrations/geo/cityDirectory';
import { displayName, findWorldCity } from '../integrations/geo/worldCities';
import {
  isBrazil,
  iso2ForProviderCountry,
  normalizeName,
  resolveLocation,
  splitProviderCity,
  stadiumTypeFor,
} from './location';
import { reconcileEvents, type StoredEvent } from './reconcile';
import { findSameStadium, type StadiumCandidate } from './stadiumMatch';

const chunk = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size),
  );

import { catalogDisplayName } from '../integrations/catalog/leagueCatalog';

const COMPETITION_NAMES: Record<string, string> = {
  'api-football:71': 'Brasileirão Série A',
  'api-football:72': 'Brasileirão Série B',
  'api-football:73': 'Copa do Brasil',
  // o provedor chama de "CONMEBOL Libertadores"
  'api-football:13': 'Copa Libertadores',
};

type Point = { lat: number; lng: number };
interface CityRef {
  id: number;
  point: Point;
}

export interface SnapshotWriteResult {
  matchId: number;
  inserted: number;
  corrected: number;
  /** ids de match_events cancelados neste snapshot */
  cancelled: number[];
}

export interface WriterStats {
  clubs: number;
  stadiums: number;
  matches: number;
  snapshots: number;
  unmatched: string[];
  warnings: string[];
}

export class IngestionWriter {
  readonly stats: WriterStats = {
    clubs: 0,
    stadiums: 0,
    matches: 0,
    snapshots: 0,
    unmatched: [],
    warnings: [],
  };

  private countryIds = new Map<string, number | null>();
  private regionIds = new Map<string, number>();
  private cities = new Map<string, CityRef | null>();
  private stadiumIds = new Map<
    string,
    { id: number; point: Point | null; source: 'STADIUM' | 'CITY' | 'NONE' }
  >();
  private clubIds = new Map<string, { id: number; point: Point | null }>();
  /** País de cada clube pelo id do provedor (as partidas não trazem país). */
  private clubCountries = new Map<string, string>();
  private competitionIds = new Map<string, number>();
  private seasonIds = new Map<string, number>();

  constructor(
    private readonly db: Db,
    private readonly provider: string,
  ) {}

  // ─────────────── geografia ───────────────

  private async countryId(providerName: string | null): Promise<number | null> {
    const name = providerName ?? 'Brazil';
    if (this.countryIds.has(name)) return this.countryIds.get(name)!;
    const iso2 = iso2ForProviderCountry(name);
    let id: number | null = null;
    if (iso2) {
      const [row] = await this.db
        .select({ id: t.countries.id })
        .from(t.countries)
        .where(eq(t.countries.iso2, iso2));
      id = row?.id ?? null;
    }
    this.countryIds.set(name, id);
    return id;
  }

  /** Id da região pelo código do globo (ISO 3166-2 ou próprio, ex.: "BR-RJ", "GB-NW"). */
  private async regionId(geoKey: string) {
    if (!this.regionIds.size) {
      const rows = await this.db
        .select({ id: t.regions.id, geoKey: t.regions.geoKey })
        .from(t.regions);
      for (const r of rows) this.regionIds.set(r.geoKey, r.id);
    }
    return this.regionIds.get(geoKey) ?? null;
  }

  /** Resolve "Cidade, Estado" do provedor para uma cidade do banco, criando-a se preciso. */
  async city(raw: string | null, countryName: string | null): Promise<CityRef | null> {
    const parts = splitProviderCity(raw);
    if (!parts) return null;
    const key = `${countryName}|${raw}`;
    if (this.cities.has(key)) return this.cities.get(key)!;

    let result: CityRef | null = null;
    const countryId = await this.countryId(countryName);
    if (countryId && isBrazil(countryName)) {
      const m = findMunicipality(parts.city, parts.region);
      const regionId = m ? await this.regionId(`BR-${m.uf}`) : null;
      if (m && regionId) {
        const normalized = normalizeName(m.name);
        await this.db
          .insert(t.cities)
          .values({
            regionId,
            countryId,
            name: m.name,
            normalizedName: normalized,
            lat: String(m.lat),
            lng: String(m.lng),
            timezone: m.timezone,
          })
          .onDuplicateKeyUpdate({ set: { name: sql`name` } });
        const [row] = await this.db
          .select({ id: t.cities.id, lat: t.cities.lat, lng: t.cities.lng })
          .from(t.cities)
          .where(and(eq(t.cities.regionId, regionId), eq(t.cities.normalizedName, normalized)));
        result = { id: row.id, point: { lat: Number(row.lat), lng: Number(row.lng) } };
      }
    } else if (countryId) {
      // fora do Brasil: base do GeoNames, com a região do globo (etapa c)
      const iso2 = iso2ForProviderCountry(countryName);
      // "Capital Federal, Ciudad de Buenos Aires": tenta a cidade e, sem ela, a 2ª parte
      const w = iso2
        ? (findWorldCity(parts.city, iso2) ??
          (parts.region ? findWorldCity(parts.region, iso2) : null))
        : null;
      if (w) {
        const normalized = normalizeName(w.name);
        const regionId = w.region ? await this.regionId(w.region) : null;
        const find = () =>
          this.db
            .select({
              id: t.cities.id,
              lat: t.cities.lat,
              lng: t.cities.lng,
              regionId: t.cities.regionId,
            })
            .from(t.cities)
            .where(
              and(
                eq(t.cities.countryId, countryId),
                regionId ? eq(t.cities.regionId, regionId) : isNull(t.cities.regionId),
                eq(t.cities.normalizedName, normalized),
              ),
            );
        let [row] = await find();
        if (!row && regionId) {
          // cidade gravada antes das regiões (Premier League, etapa b): ganha a região agora
          const [old] = await this.db
            .select({ id: t.cities.id })
            .from(t.cities)
            .where(
              and(
                eq(t.cities.countryId, countryId),
                isNull(t.cities.regionId),
                eq(t.cities.normalizedName, normalized),
              ),
            );
          if (old) await this.db.update(t.cities).set({ regionId }).where(eq(t.cities.id, old.id));
          [row] = await find();
        }
        if (!row) {
          await this.db.insert(t.cities).values({
            regionId,
            countryId,
            name: displayName(w),
            normalizedName: normalized,
            lat: String(w.lat),
            lng: String(w.lng),
            timezone: w.timezone,
          });
          [row] = await find();
        }
        result = { id: row.id, point: { lat: Number(row.lat), lng: Number(row.lng) } };
      }
    }
    if (!result) this.stats.unmatched.push(`${raw} (${countryName ?? '?'})`);
    this.cities.set(key, result);
    return result;
  }

  /** País da partida: o do mandante; senão, o da competição (exceto torneio internacional). */
  private countryOf(m: PlanetMatch) {
    return (
      m.home.countryName ??
      this.clubCountries.get(m.home.externalId) ??
      (m.competition.type === 'INTERNATIONAL' ? null : m.competition.countryName) ??
      'Brazil'
    );
  }

  // ─────────────── referência ───────────────

  async stadium(venue: PlanetVenue, countryName: string | null) {
    const cached = this.stadiumIds.get(venue.externalId);
    if (cached && venue.capacity === null) return cached;

    const normalized = normalizeName(venue.name);
    // catálogo editorial só cobre o Brasil: "independencia" não pode casar estádio de outro país
    const known = isBrazil(countryName)
      ? STADIUM_OVERRIDES.find((o) => o.match.some((m) => normalized.includes(m)))
      : undefined;
    const city = await this.city(venue.city, countryName);

    // O provedor às vezes manda o mesmo estádio com outro ID (ou sem ID, só o nome):
    // se já existe um com nome parecido no mesmo lugar, reaproveita em vez de criar outro.
    const existing = await this.knownStadiums();
    if (!existing.some((s) => s.externalId === venue.externalId)) {
      const same = findSameStadium(
        {
          name: known?.name ?? venue.name,
          cityId: city?.id ?? null,
          lat: known?.lat ?? null,
          lng: known?.lng ?? null,
        },
        existing,
      );
      if (same) {
        if (venue.capacity !== null || city)
          await this.db
            .update(t.stadiums)
            .set({
              capacity: sql`coalesce(${t.stadiums.capacity}, ${venue.capacity})`,
              cityId: sql`coalesce(${t.stadiums.cityId}, ${city?.id ?? null})`,
            })
            .where(eq(t.stadiums.id, same.id));
        const point =
          same.lat !== null && same.lng !== null ? { lat: same.lat, lng: same.lng } : null;
        const ref = {
          id: same.id,
          point: point ?? city?.point ?? null,
          source: point
            ? ('STADIUM' as const)
            : city?.point
              ? ('CITY' as const)
              : ('NONE' as const),
        };
        if (!cached)
          this.stats.warnings.push(
            `Estádio "${venue.name}" (ID ${venue.externalId}) é o mesmo que "${same.name}" (#${same.id}): reaproveitado`,
          );
        this.stadiumIds.set(venue.externalId, ref);
        return ref;
      }
    }

    await this.db
      .insert(t.stadiums)
      .values({
        provider: this.provider,
        externalId: venue.externalId,
        cityId: city?.id ?? null,
        name: known?.name ?? venue.name,
        capacity: venue.capacity,
        lat: known ? String(known.lat) : null,
        lng: known ? String(known.lng) : null,
        stadiumType: stadiumTypeFor(venue.capacity),
        hasRoof: known?.roof ?? false,
      })
      .onDuplicateKeyUpdate({
        set: {
          ...fromValues(t.stadiums, ['name', 'updatedAt']),
          ...keepIfNull(t.stadiums, ['cityId', 'capacity', 'lat', 'lng']),
          // porte acompanha a capacidade só quando ela é conhecida
          stadiumType: sql.raw(
            'IF(VALUES(`capacity`) IS NULL, `stadium_type`, VALUES(`stadium_type`))',
          ),
        },
      });

    const [row] = await this.db
      .select({
        id: t.stadiums.id,
        lat: t.stadiums.lat,
        lng: t.stadiums.lng,
        cityId: t.stadiums.cityId,
      })
      .from(t.stadiums)
      .where(
        and(eq(t.stadiums.provider, this.provider), eq(t.stadiums.externalId, venue.externalId)),
      );

    const own = row.lat !== null && row.lng !== null;
    const point = own ? { lat: Number(row.lat), lng: Number(row.lng) } : (city?.point ?? null);
    const ref = {
      id: row.id,
      point,
      source: own ? ('STADIUM' as const) : point ? ('CITY' as const) : ('NONE' as const),
    };
    if (!cached) this.stats.stadiums++;
    this.stadiumIds.set(venue.externalId, ref);
    if (!existing.some((s) => s.id === row.id))
      existing.push({
        id: row.id,
        externalId: venue.externalId,
        name: known?.name ?? venue.name,
        cityId: row.cityId,
        lat: own ? Number(row.lat) : null,
        lng: own ? Number(row.lng) : null,
      });
    return ref;
  }

  private stadiumList: (StadiumCandidate & { externalId: string })[] | null = null;

  /** Estádios deste provedor já no banco (lidos uma vez por importação). */
  private async knownStadiums() {
    if (!this.stadiumList) {
      const rows = await this.db
        .select({
          id: t.stadiums.id,
          externalId: t.stadiums.externalId,
          name: t.stadiums.name,
          cityId: t.stadiums.cityId,
          lat: t.stadiums.lat,
          lng: t.stadiums.lng,
        })
        .from(t.stadiums)
        .where(eq(t.stadiums.provider, this.provider));
      this.stadiumList = rows.map((r) => ({
        ...r,
        lat: r.lat === null ? null : Number(r.lat),
        lng: r.lng === null ? null : Number(r.lng),
      }));
    }
    return this.stadiumList;
  }

  async club(team: PlanetTeam) {
    const cached = this.clubIds.get(team.externalId);
    // Times vindos da lista de partidas não trazem estádio; os de /teams trazem.
    if (cached && !team.venue) return cached;

    const countryName = team.countryName ?? this.clubCountries.get(team.externalId) ?? 'Brazil';
    const countryId = await this.countryId(countryName);
    if (!countryId) throw new Error(`País do clube ${team.name} não encontrado no seed.`);
    this.clubCountries.set(team.externalId, countryName);
    // nomes e cores do catálogo são de clubes brasileiros (evita "Nacional", "Racing"...)
    const override = isBrazil(countryName) ? CLUB_OVERRIDES[normalizeName(team.name)] : undefined;
    const stadium = team.venue ? await this.stadium(team.venue, countryName) : null;
    const city = team.venue ? await this.city(team.venue.city, countryName) : null;

    await this.db
      .insert(t.clubs)
      .values({
        provider: this.provider,
        externalId: team.externalId,
        countryId,
        cityId: city?.id ?? null,
        name: override?.name ?? team.name,
        shortName: override?.shortName ?? null,
        logoUrl: team.logoUrl,
        primaryColor: override?.primary ?? null,
        secondaryColor: override?.secondary ?? null,
        textColor: override?.text ?? null,
      })
      .onDuplicateKeyUpdate({
        set: {
          ...fromValues(t.clubs, ['name', 'updatedAt']),
          ...keepIfNull(t.clubs, [
            'cityId',
            'shortName',
            'logoUrl',
            'primaryColor',
            'secondaryColor',
            'textColor',
          ]),
        },
      });
    const [row] = await this.db
      .select({ id: t.clubs.id })
      .from(t.clubs)
      .where(and(eq(t.clubs.provider, this.provider), eq(t.clubs.externalId, team.externalId)));

    if (stadium) {
      const existing = await this.db
        .select({ id: t.clubStadiums.id })
        .from(t.clubStadiums)
        .where(and(eq(t.clubStadiums.clubId, row.id), eq(t.clubStadiums.stadiumId, stadium.id)));
      if (!existing.length) {
        await this.db
          .update(t.clubStadiums)
          .set({ isPrimary: false })
          .where(eq(t.clubStadiums.clubId, row.id));
        await this.db
          .insert(t.clubStadiums)
          .values({ clubId: row.id, stadiumId: stadium.id, isPrimary: true });
      }
    }

    const ref = { id: row.id, point: stadium?.point ?? city?.point ?? cached?.point ?? null };
    if (!cached) this.stats.clubs++;
    this.clubIds.set(team.externalId, ref);
    return ref;
  }

  /**
   * Estádio principal de cada mandante da temporada = onde ele mais mandou jogos
   * nela (o /teams do provedor traz o estádio de hoje: o Everton aparece no
   * Hill Dickinson, mas a temporada 2024/25 foi no Goodison Park). Só vale para
   * clubes sem partidas em casa depois desta temporada, para uma temporada
   * antiga importada depois não desfazer a mais nova. Devolve as trocas feitas.
   */
  async seasonHomeStadiums(seasonId: number) {
    const [rows] = (await this.db.execute(sql`
      select m.home_team_id club_id, c.name club, m.stadium_id, s.name stadium, count(*) games
      from matches m
      join clubs c on c.id = m.home_team_id
      join stadiums s on s.id = m.stadium_id
      where m.season_id = ${seasonId}
        and not exists (
          select 1 from matches later
          where later.home_team_id = m.home_team_id and later.season_id <> ${seasonId}
            and later.scheduled_at_utc > (
              select max(scheduled_at_utc) from matches x where x.season_id = ${seasonId}
            )
        )
      group by m.home_team_id, c.name, m.stadium_id, s.name
      order by m.home_team_id, games desc, m.stadium_id`)) as unknown as [
      { club_id: number; club: string; stadium_id: number; stadium: string; games: number }[],
    ];
    const best = new Map<number, (typeof rows)[number]>();
    for (const r of rows) if (!best.has(Number(r.club_id))) best.set(Number(r.club_id), r);
    const changed: string[] = [];
    for (const [clubId, r] of best) {
      const stadiumId = Number(r.stadium_id);
      const links = await this.db
        .select({ stadiumId: t.clubStadiums.stadiumId, isPrimary: t.clubStadiums.isPrimary })
        .from(t.clubStadiums)
        .where(eq(t.clubStadiums.clubId, clubId));
      if (links.some((l) => l.stadiumId === stadiumId && l.isPrimary)) continue;
      await this.db
        .update(t.clubStadiums)
        .set({ isPrimary: false })
        .where(eq(t.clubStadiums.clubId, clubId));
      if (links.some((l) => l.stadiumId === stadiumId))
        await this.db
          .update(t.clubStadiums)
          .set({ isPrimary: true })
          .where(and(eq(t.clubStadiums.clubId, clubId), eq(t.clubStadiums.stadiumId, stadiumId)));
      else await this.db.insert(t.clubStadiums).values({ clubId, stadiumId, isPrimary: true });
      changed.push(`${r.club}: ${r.stadium} (${r.games} jogos em casa)`);
    }
    return changed;
  }

  async competition(c: PlanetCompetition) {
    if (this.competitionIds.has(c.externalId)) return this.competitionIds.get(c.externalId)!;
    const countryId = c.type === 'INTERNATIONAL' ? null : await this.countryId(c.countryName);
    await this.db
      .insert(t.competitions)
      .values({
        provider: this.provider,
        externalId: c.externalId,
        countryId,
        name:
          COMPETITION_NAMES[`${this.provider}:${c.externalId}`] ??
          // nome do catálogo em português ("Paulista - A1" → "Paulistão")
          catalogDisplayName({
            provider: this.provider,
            externalId: c.externalId,
            name: c.name,
            countryName: c.type === 'INTERNATIONAL' ? null : c.countryName,
          }) ??
          c.name,
        type: c.type,
        logoUrl: c.logoUrl,
      })
      .onDuplicateKeyUpdate({
        set: {
          ...fromValues(t.competitions, ['name', 'updatedAt']),
          ...keepIfNull(t.competitions, ['logoUrl']),
        },
      });
    const [row] = await this.db
      .select({ id: t.competitions.id })
      .from(t.competitions)
      .where(
        and(
          eq(t.competitions.provider, this.provider),
          eq(t.competitions.externalId, c.externalId),
        ),
      );
    this.competitionIds.set(c.externalId, row.id);
    return row.id;
  }

  async season(competitionId: number, competitionExternalId: string, name: string) {
    const externalId = `${competitionExternalId}-${name}`;
    if (this.seasonIds.has(externalId)) return this.seasonIds.get(externalId)!;
    await this.db
      .insert(t.seasons)
      .values({ competitionId, provider: this.provider, externalId, name })
      .onDuplicateKeyUpdate({ set: fromValues(t.seasons, ['updatedAt']) });
    const [row] = await this.db
      .select({ id: t.seasons.id })
      .from(t.seasons)
      .where(and(eq(t.seasons.provider, this.provider), eq(t.seasons.externalId, externalId)));
    this.seasonIds.set(externalId, row.id);
    return row.id;
  }

  // ─────────────── partidas ───────────────

  /** Grava várias partidas (ex.: a temporada inteira) em lotes. Devolve externalId → id. */
  async matches(list: PlanetMatch[]) {
    const rows = [];
    for (const m of list) {
      const competitionId = await this.competition(m.competition);
      const seasonId = await this.season(competitionId, m.competition.externalId, m.season);
      const home = await this.club(m.home);
      const away = await this.club(m.away);
      // a partida não traz país: vale o do mandante (gravado ao importar os times)
      const stadium = m.venue ? await this.stadium(m.venue, this.countryOf(m)) : null;
      if (
        m.status === 'SCHEDULED' &&
        m.providerStatus &&
        !['NS', 'TBD'].includes(m.providerStatus)
      ) {
        this.stats.warnings.push(
          `status desconhecido ${m.providerStatus} na partida ${m.externalId}`,
        );
      }
      // estádio (catálogo) → cidade do estádio → cidade do clube mandante (§7)
      const location = stadium?.point
        ? { source: stadium.source, ...stadium.point }
        : resolveLocation(null, null, home.point);
      rows.push({
        provider: this.provider,
        externalId: m.externalId,
        competitionId,
        seasonId,
        homeTeamId: home.id,
        awayTeamId: away.id,
        stadiumId: stadium?.id ?? null,
        status: m.status,
        currentPeriod: m.currentPeriod,
        minute: m.minute,
        extraMinute: m.extraMinute,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
        homePenalties: m.homePenalties,
        awayPenalties: m.awayPenalties,
        scheduledAtUtc: m.scheduledAtUtc,
        startedAtUtc: m.startedAtUtc,
        round: m.round,
        locationSource: location.source,
        locationLat: location.lat === null ? null : String(location.lat),
        locationLng: location.lng === null ? null : String(location.lng),
        lastSyncedAt: new Date(),
      });
    }

    for (const part of chunk(rows, 100)) {
      await this.db
        .insert(t.matches)
        .values(part)
        .onDuplicateKeyUpdate({
          set: fromValues(t.matches, [
            'competitionId',
            'seasonId',
            'homeTeamId',
            'awayTeamId',
            'stadiumId',
            'status',
            'currentPeriod',
            'minute',
            'extraMinute',
            'homeScore',
            'awayScore',
            'homePenalties',
            'awayPenalties',
            'scheduledAtUtc',
            'startedAtUtc',
            'round',
            'locationSource',
            'locationLat',
            'locationLng',
            'lastSyncedAt',
            'updatedAt',
          ]),
        });
    }
    this.stats.matches += rows.length;

    const ids = new Map<string, number>();
    for (const part of chunk(
      list.map((m) => m.externalId),
      500,
    )) {
      const found = await this.db
        .select({ id: t.matches.id, externalId: t.matches.externalId })
        .from(t.matches)
        .where(and(eq(t.matches.provider, this.provider), inArray(t.matches.externalId, part)));
      for (const r of found) ids.set(r.externalId, r.id);
    }
    return ids;
  }

  // ─────────────── snapshot (eventos, estatísticas, escalações) ───────────────

  private async players(refs: (PlanetRef & { position?: 'GK' | 'DF' | 'MF' | 'FW' | null })[]) {
    const unique = new Map(
      refs.filter((r) => !r.externalId.startsWith('name:')).map((r) => [r.externalId, r]),
    );
    if (!unique.size) return new Map<string, number>();
    await this.db
      .insert(t.players)
      .values(
        [...unique.values()].map((p) => ({
          provider: this.provider,
          externalId: p.externalId,
          name: p.name,
          position: p.position ?? null,
        })),
      )
      .onDuplicateKeyUpdate({
        set: { ...keepIfNull(t.players, ['position']), ...fromValues(t.players, ['updatedAt']) },
      });
    const rows = await this.db
      .select({ id: t.players.id, externalId: t.players.externalId })
      .from(t.players)
      .where(
        and(
          eq(t.players.provider, this.provider),
          inArray(t.players.externalId, [...unique.keys()]),
        ),
      );
    return new Map(rows.map((r) => [r.externalId, r.id]));
  }

  /** Grava o snapshot e devolve o que mudou nos eventos (para avisar os clientes). */
  async snapshot(snap: MatchSnapshot): Promise<SnapshotWriteResult> {
    const matchId = (await this.matches([snap.match])).get(snap.match.externalId)!;
    const now = snap.capturedAtUtc;
    const teamIds = new Map([
      [snap.match.home.externalId, (await this.club(snap.match.home)).id],
      [snap.match.away.externalId, (await this.club(snap.match.away)).id],
    ]);

    // jogadores: escalações primeiro (têm posição), depois quem aparece nos eventos
    const playerIds = await this.players([
      ...snap.lineups.flatMap((l) => l.players.map((p) => ({ ...p.player, position: p.position }))),
      ...snap.events.flatMap((e) => [e.player, e.assist].filter((p): p is PlanetRef => !!p)),
    ]);
    const extOf = new Map([...playerIds].map(([ext, id]) => [id, ext]));

    // ---- eventos ----
    const storedRows = await this.db
      .select()
      .from(t.matchEvents)
      .where(eq(t.matchEvents.matchId, matchId));
    const stored: StoredEvent[] = storedRows.map((r) => ({
      id: r.id,
      fingerprint: r.fingerprint,
      status: r.status,
      missingCount: r.missingCount,
      type: r.type,
      detail: r.detail,
      playerExternalId: r.playerId ? (extOf.get(r.playerId) ?? `#${r.playerId}`) : null,
      assistExternalId: r.assistPlayerId
        ? (extOf.get(r.assistPlayerId) ?? `#${r.assistPlayerId}`)
        : null,
    }));
    const { ops, suspicious } = reconcileEvents(stored, snap.events);
    if (suspicious)
      this.stats.warnings.push(`snapshot suspeito ignorado na partida ${snap.match.externalId}`);

    const eventFields = (e: (typeof ops)[number] & { event: unknown }) => {
      const ev = e.event as Parameters<typeof reconcileEvents>[1][number] & { fingerprint: string };
      return {
        externalId: ev.externalId,
        fingerprint: ev.fingerprint,
        type: ev.type,
        detail: ev.detail,
        teamId: ev.teamExternalId ? (teamIds.get(ev.teamExternalId) ?? null) : null,
        playerId: ev.player ? (playerIds.get(ev.player.externalId) ?? null) : null,
        assistPlayerId: ev.assist ? (playerIds.get(ev.assist.externalId) ?? null) : null,
        minute: ev.minute,
        extraMinute: ev.extraMinute,
      };
    };

    const inserts = ops.filter((o) => o.kind === 'insert');
    if (inserts.length) {
      await this.db.insert(t.matchEvents).values(
        inserts.map((o) => ({
          ...eventFields(o),
          matchId,
          status: 'VALID' as const,
          firstSeenAt: now,
          lastSeenAt: now,
        })),
      );
    }
    for (const o of ops) {
      if (o.kind === 'update') {
        await this.db
          .update(t.matchEvents)
          .set({
            ...eventFields(o),
            status: o.status,
            missingCount: 0,
            lastSeenAt: now,
            cancelledAt: null,
          })
          .where(eq(t.matchEvents.id, o.id));
      } else if (o.kind === 'missing') {
        await this.db
          .update(t.matchEvents)
          .set({ missingCount: o.missingCount })
          .where(eq(t.matchEvents.id, o.id));
      } else if (o.kind === 'cancel') {
        await this.db
          .update(t.matchEvents)
          .set({ status: 'CANCELLED', cancelledAt: now })
          .where(eq(t.matchEvents.id, o.id));
      }
    }
    const seen = ops.filter((o) => o.kind === 'seen').map((o) => (o as { id: number }).id);
    if (seen.length) {
      await this.db
        .update(t.matchEvents)
        .set({ missingCount: 0, lastSeenAt: now })
        .where(inArray(t.matchEvents.id, seen));
    }

    // ---- estatísticas ----
    const stats = snap.statistics
      .filter((s) => teamIds.has(s.teamExternalId))
      .map((s) => ({
        matchId,
        teamId: teamIds.get(s.teamExternalId)!,
        period: s.period,
        statType: s.statType,
        valueNumeric: s.valueNumeric === null ? null : String(s.valueNumeric),
        valueText: s.valueText,
      }));
    if (stats.length) {
      await this.db
        .insert(t.matchStatistics)
        .values(stats)
        .onDuplicateKeyUpdate({
          set: fromValues(t.matchStatistics, ['valueNumeric', 'valueText', 'updatedAt']),
        });
    }

    // ---- escalações ----
    for (const l of snap.lineups) {
      const teamId = teamIds.get(l.teamExternalId);
      if (!teamId) continue;
      await this.db
        .insert(t.lineups)
        .values({
          matchId,
          teamId,
          formation: l.formation,
          coachName: l.coachName,
          kitPrimaryColor: l.kitPrimaryColor,
          kitNumberColor: l.kitNumberColor,
        })
        .onDuplicateKeyUpdate({
          set: fromValues(t.lineups, [
            'formation',
            'coachName',
            'kitPrimaryColor',
            'kitNumberColor',
            'updatedAt',
          ]),
        });
      const [lineup] = await this.db
        .select({ id: t.lineups.id })
        .from(t.lineups)
        .where(and(eq(t.lineups.matchId, matchId), eq(t.lineups.teamId, teamId)));
      await this.db.delete(t.lineupPlayers).where(eq(t.lineupPlayers.lineupId, lineup.id));
      const rows = l.players
        .filter((p) => playerIds.has(p.player.externalId))
        .map((p) => ({
          lineupId: lineup.id,
          playerId: playerIds.get(p.player.externalId)!,
          shirtNumber: p.number,
          position: p.position,
          grid: p.grid,
          isStarter: p.isStarter,
        }));
      // o mesmo jogador não pode aparecer duas vezes na mesma escalação
      const dedup = [...new Map(rows.map((r) => [r.playerId, r])).values()];
      if (dedup.length) await this.db.insert(t.lineupPlayers).values(dedup);
    }

    this.stats.snapshots++;
    return {
      matchId,
      inserted: inserts.length,
      corrected: ops.filter((o) => o.kind === 'update').length,
      cancelled: ops.filter((o) => o.kind === 'cancel').map((o) => (o as { id: number }).id),
    };
  }
}
