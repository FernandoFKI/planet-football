/**
 * Planet Football 3D — schema do banco (docs/DATABASE.md).
 * MySQL 8 / MariaDB 10.6+, utf8mb4. Todas as datas em UTC.
 * Pós-MVP (usuários e favoritos) ainda não está aqui.
 */
import {
  bigint,
  boolean,
  char,
  date,
  datetime,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  tinyint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

// ─────────────── helpers ───────────────

const id = () => bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey();
const fk = (name: string) => bigint(name, { mode: 'number', unsigned: true });
const utc = (name: string) => datetime(name, { mode: 'date', fsp: 3 });
const coord = (name: string) => decimal(name, { precision: 9, scale: 6 });
const timestamps = {
  createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};
/** Entidades vindas de um provedor externo (ARCHITECTURE.md §6). */
const external = {
  provider: varchar('provider', { length: 32 }).notNull(),
  externalId: varchar('external_id', { length: 64 }).notNull(),
};

// ─────────────── enums (espelhados em packages/shared) ───────────────

export const MATCH_STATUS = [
  'SCHEDULED',
  'LIVE',
  'HALFTIME',
  'FINISHED',
  'POSTPONED',
  'CANCELLED',
  'SUSPENDED',
] as const;
export const MATCH_PERIOD = ['1H', 'HT', '2H', 'ET', 'PEN'] as const;
export const LOCATION_SOURCE = ['STADIUM', 'CITY', 'CLUB', 'NONE'] as const;
export const STADIUM_TYPE = ['SMALL', 'MEDIUM', 'LARGE', 'ARENA'] as const;
export const EVENT_TYPE = [
  'GOAL',
  'OWN_GOAL',
  'PENALTY_GOAL',
  'MISSED_PENALTY',
  'YELLOW',
  'SECOND_YELLOW',
  'RED',
  'SUBSTITUTION',
  'VAR',
] as const;

// ─────────────── geografia (seed próprio) ───────────────

export const countries = mysqlTable(
  'countries',
  {
    id: id(),
    iso2: char('iso2', { length: 2 }),
    code: varchar('code', { length: 10 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    geoKey: varchar('geo_key', { length: 64 }).notNull(),
    centroidLat: coord('centroid_lat').notNull(),
    centroidLng: coord('centroid_lng').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('countries_code_uq').on(t.code), index('countries_iso2_idx').on(t.iso2)],
);

export const regions = mysqlTable(
  'regions',
  {
    id: id(),
    countryId: fk('country_id')
      .notNull()
      .references(() => countries.id),
    code: varchar('code', { length: 10 }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    /** ISO 3166-2 (ex.: BR-SP): id da feição no TopoJSON e na URL. */
    geoKey: varchar('geo_key', { length: 64 }).notNull(),
    centroidLat: coord('centroid_lat').notNull(),
    centroidLng: coord('centroid_lng').notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('regions_country_code_uq').on(t.countryId, t.code),
    uniqueIndex('regions_geo_key_uq').on(t.geoKey),
  ],
);

export const cities = mysqlTable(
  'cities',
  {
    id: id(),
    regionId: fk('region_id').references(() => regions.id),
    countryId: fk('country_id')
      .notNull()
      .references(() => countries.id),
    name: varchar('name', { length: 120 }).notNull(),
    normalizedName: varchar('normalized_name', { length: 120 }).notNull(),
    lat: coord('lat').notNull(),
    lng: coord('lng').notNull(),
    timezone: varchar('timezone', { length: 64 }).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('cities_region_name_uq').on(t.regionId, t.normalizedName),
    index('cities_country_name_idx').on(t.countryId, t.normalizedName),
  ],
);

// ─────────────── futebol — referência ───────────────

export const stadiums = mysqlTable(
  'stadiums',
  {
    id: id(),
    ...external,
    cityId: fk('city_id').references(() => cities.id),
    name: varchar('name', { length: 150 }).notNull(),
    capacity: int('capacity'),
    lat: coord('lat'),
    lng: coord('lng'),
    stadiumType: mysqlEnum('stadium_type', STADIUM_TYPE).notNull().default('MEDIUM'),
    tiers: tinyint('tiers').notNull().default(2),
    hasRoof: boolean('has_roof').notNull().default(false),
    modelUrl: varchar('model_url', { length: 255 }),
    cameraDistance: decimal('camera_distance', { precision: 6, scale: 2 }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('stadiums_external_uq').on(t.provider, t.externalId),
    index('stadiums_city_idx').on(t.cityId),
  ],
);

export const clubs = mysqlTable(
  'clubs',
  {
    id: id(),
    ...external,
    countryId: fk('country_id')
      .notNull()
      .references(() => countries.id),
    cityId: fk('city_id').references(() => cities.id),
    name: varchar('name', { length: 120 }).notNull(),
    shortName: varchar('short_name', { length: 40 }),
    logoUrl: varchar('logo_url', { length: 255 }),
    primaryColor: char('primary_color', { length: 7 }),
    secondaryColor: char('secondary_color', { length: 7 }),
    textColor: char('text_color', { length: 7 }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('clubs_external_uq').on(t.provider, t.externalId),
    index('clubs_name_idx').on(t.name),
  ],
);

export const clubStadiums = mysqlTable(
  'club_stadiums',
  {
    id: id(),
    clubId: fk('club_id')
      .notNull()
      .references(() => clubs.id),
    stadiumId: fk('stadium_id')
      .notNull()
      .references(() => stadiums.id),
    isPrimary: boolean('is_primary').notNull().default(true),
    validFrom: date('valid_from', { mode: 'string' }),
    validUntil: date('valid_until', { mode: 'string' }),
    ...timestamps,
  },
  (t) => [
    index('club_stadiums_club_idx').on(t.clubId, t.isPrimary),
    index('club_stadiums_stadium_idx').on(t.stadiumId),
  ],
);

export const competitions = mysqlTable(
  'competitions',
  {
    id: id(),
    ...external,
    countryId: fk('country_id').references(() => countries.id),
    name: varchar('name', { length: 120 }).notNull(),
    type: mysqlEnum('type', ['LEAGUE', 'CUP', 'INTERNATIONAL']).notNull(),
    logoUrl: varchar('logo_url', { length: 255 }),
    isMonitored: boolean('is_monitored').notNull().default(false),
    ...timestamps,
  },
  (t) => [uniqueIndex('competitions_external_uq').on(t.provider, t.externalId)],
);

export const seasons = mysqlTable(
  'seasons',
  {
    id: id(),
    competitionId: fk('competition_id')
      .notNull()
      .references(() => competitions.id),
    ...external,
    name: varchar('name', { length: 20 }).notNull(),
    startDate: date('start_date', { mode: 'string' }),
    endDate: date('end_date', { mode: 'string' }),
    isCurrent: boolean('is_current').notNull().default(false),
    /** A lista oficial de líderes ficou sem alguém por dado inconsistente da fonte. */
    leadersPartial: boolean('leaders_partial').notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('seasons_external_uq').on(t.provider, t.externalId),
    uniqueIndex('seasons_competition_name_uq').on(t.competitionId, t.name),
  ],
);

export const players = mysqlTable(
  'players',
  {
    id: id(),
    ...external,
    name: varchar('name', { length: 120 }).notNull(),
    firstName: varchar('first_name', { length: 80 }),
    lastName: varchar('last_name', { length: 80 }),
    nationalityCountryId: fk('nationality_country_id').references(() => countries.id),
    position: mysqlEnum('position', ['GK', 'DF', 'MF', 'FW']),
    photoUrl: varchar('photo_url', { length: 255 }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('players_external_uq').on(t.provider, t.externalId),
    index('players_name_idx').on(t.name),
  ],
);

/** Lista de líderes da temporada vinda do provedor (artilharia, assistências). */
export const LEADER_KIND = ['SCORERS', 'ASSISTS'] as const;

/**
 * Artilharia e assistências oficiais por competição e temporada (API-Football
 * /players/topscorers e /players/topassists). Cada importação substitui a lista
 * daquela temporada e tipo. `position` é a ordem da lista (1 = líder).
 */
export const seasonLeaders = mysqlTable(
  'season_leaders',
  {
    id: id(),
    seasonId: fk('season_id')
      .notNull()
      .references(() => seasons.id),
    kind: mysqlEnum('kind', LEADER_KIND).notNull(),
    position: tinyint('position', { unsigned: true }).notNull(),
    playerId: fk('player_id')
      .notNull()
      .references(() => players.id),
    clubId: fk('club_id').references(() => clubs.id),
    goals: int('goals', { unsigned: true }).notNull().default(0),
    penalties: int('penalties', { unsigned: true }).notNull().default(0),
    assists: int('assists', { unsigned: true }).notNull().default(0),
    appearances: int('appearances', { unsigned: true }),
    /** De onde veio a lista (ex.: api-football). */
    source: varchar('source', { length: 32 }).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('season_leaders_uq').on(t.seasonId, t.kind, t.playerId),
    index('season_leaders_order_idx').on(t.seasonId, t.kind, t.position),
    index('season_leaders_player_idx').on(t.playerId),
  ],
);

/**
 * Grupo de cada clube na fase de grupos de uma copa (Libertadores): "Grupo A".
 * Vem de /standings do provedor (1 chamada por temporada). Sem ele, os grupos
 * saem das partidas (quem jogou com quem) com nomes "Grupo 1", "Grupo 2"...
 */
export const seasonGroups = mysqlTable(
  'season_groups',
  {
    id: id(),
    seasonId: fk('season_id')
      .notNull()
      .references(() => seasons.id),
    clubId: fk('club_id')
      .notNull()
      .references(() => clubs.id),
    name: varchar('name', { length: 40 }).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('season_groups_uq').on(t.seasonId, t.clubId)],
);

// ─────────────── futebol — partidas ───────────────

export const matches = mysqlTable(
  'matches',
  {
    id: id(),
    ...external,
    competitionId: fk('competition_id')
      .notNull()
      .references(() => competitions.id),
    seasonId: fk('season_id')
      .notNull()
      .references(() => seasons.id),
    homeTeamId: fk('home_team_id')
      .notNull()
      .references(() => clubs.id),
    awayTeamId: fk('away_team_id')
      .notNull()
      .references(() => clubs.id),
    stadiumId: fk('stadium_id').references(() => stadiums.id),
    status: mysqlEnum('status', MATCH_STATUS).notNull(),
    currentPeriod: mysqlEnum('current_period', MATCH_PERIOD),
    minute: tinyint('minute'),
    extraMinute: tinyint('extra_minute'),
    /** Fonte da verdade: placar do provedor (ARCHITECTURE.md §10). */
    homeScore: tinyint('home_score'),
    awayScore: tinyint('away_score'),
    homePenalties: tinyint('home_penalties'),
    awayPenalties: tinyint('away_penalties'),
    scheduledAtUtc: utc('scheduled_at_utc').notNull(),
    startedAtUtc: utc('started_at_utc'),
    finishedAtUtc: utc('finished_at_utc'),
    round: varchar('round', { length: 60 }),
    locationSource: mysqlEnum('location_source', LOCATION_SOURCE).notNull().default('NONE'),
    locationLat: coord('location_lat'),
    locationLng: coord('location_lng'),
    lastSyncedAt: utc('last_synced_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('matches_external_uq').on(t.provider, t.externalId),
    index('matches_status_date_idx').on(t.status, t.scheduledAtUtc),
    index('matches_stadium_date_idx').on(t.stadiumId, t.scheduledAtUtc),
    index('matches_competition_season_idx').on(t.competitionId, t.seasonId),
    index('matches_home_idx').on(t.homeTeamId),
    index('matches_away_idx').on(t.awayTeamId),
  ],
);

export const matchEvents = mysqlTable(
  'match_events',
  {
    id: id(),
    matchId: fk('match_id')
      .notNull()
      .references(() => matches.id),
    externalId: varchar('external_id', { length: 64 }),
    /** tipo|time|minuto|acréscimo|ordinal (ARCHITECTURE.md §9). */
    fingerprint: varchar('fingerprint', { length: 80 }).notNull(),
    type: mysqlEnum('type', EVENT_TYPE).notNull(),
    detail: varchar('detail', { length: 120 }),
    teamId: fk('team_id').references(() => clubs.id),
    playerId: fk('player_id').references(() => players.id),
    assistPlayerId: fk('assist_player_id').references(() => players.id),
    minute: tinyint('minute').notNull(),
    extraMinute: tinyint('extra_minute'),
    status: mysqlEnum('status', ['VALID', 'CORRECTED', 'CANCELLED']).notNull().default('VALID'),
    missingCount: tinyint('missing_count').notNull().default(0),
    firstSeenAt: utc('first_seen_at').notNull(),
    lastSeenAt: utc('last_seen_at').notNull(),
    cancelledAt: utc('cancelled_at'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('match_events_fingerprint_uq').on(t.matchId, t.fingerprint),
    uniqueIndex('match_events_external_uq').on(t.matchId, t.externalId),
    index('match_events_timeline_idx').on(t.matchId, t.status, t.minute),
  ],
);

export const matchStatistics = mysqlTable(
  'match_statistics',
  {
    matchId: fk('match_id')
      .notNull()
      .references(() => matches.id),
    teamId: fk('team_id')
      .notNull()
      .references(() => clubs.id),
    period: mysqlEnum('period', ['ALL', '1H', '2H', 'ET']).notNull(),
    statType: varchar('stat_type', { length: 40 }).notNull(),
    /** NULL = não informado (nunca zero). */
    valueNumeric: decimal('value_numeric', { precision: 10, scale: 2 }),
    valueText: varchar('value_text', { length: 40 }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.matchId, t.teamId, t.period, t.statType] })],
);

export const lineups = mysqlTable(
  'lineups',
  {
    id: id(),
    matchId: fk('match_id')
      .notNull()
      .references(() => matches.id),
    teamId: fk('team_id')
      .notNull()
      .references(() => clubs.id),
    formation: varchar('formation', { length: 12 }),
    coachName: varchar('coach_name', { length: 120 }),
    kitPrimaryColor: char('kit_primary_color', { length: 7 }),
    kitNumberColor: char('kit_number_color', { length: 7 }),
    ...timestamps,
  },
  (t) => [uniqueIndex('lineups_match_team_uq').on(t.matchId, t.teamId)],
);

export const lineupPlayers = mysqlTable(
  'lineup_players',
  {
    id: id(),
    lineupId: fk('lineup_id')
      .notNull()
      .references(() => lineups.id, { onDelete: 'cascade' }),
    playerId: fk('player_id')
      .notNull()
      .references(() => players.id),
    shirtNumber: tinyint('shirt_number'),
    position: varchar('position', { length: 8 }),
    grid: varchar('grid', { length: 8 }),
    isStarter: boolean('is_starter').notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex('lineup_players_uq').on(t.lineupId, t.playerId)],
);

// ─────────────── sincronização ───────────────

export const syncState = mysqlTable(
  'sync_state',
  {
    matchId: fk('match_id')
      .primaryKey()
      .references(() => matches.id),
    pollTier: mysqlEnum('poll_tier', [
      'SCHEDULED',
      'UPCOMING',
      'LIVE',
      'COOLDOWN',
      'DONE',
    ]).notNull(),
    nextPollAt: utc('next_poll_at').notNull(),
    lastSuccessAt: utc('last_success_at'),
    lastSnapshotHash: char('last_snapshot_hash', { length: 64 }),
    consecutiveErrors: tinyint('consecutive_errors').notNull().default(0),
    lastError: varchar('last_error', { length: 255 }),
    ...timestamps,
  },
  (t) => [index('sync_state_tier_idx').on(t.pollTier, t.nextPollAt)],
);

export const unmatchedLocations = mysqlTable(
  'unmatched_locations',
  {
    id: id(),
    entityType: mysqlEnum('entity_type', ['STADIUM', 'CLUB']).notNull(),
    entityId: fk('entity_id').notNull(),
    rawCity: varchar('raw_city', { length: 120 }).notNull(),
    rawCountry: varchar('raw_country', { length: 100 }).notNull(),
    resolved: boolean('resolved').notNull().default(false),
    ...timestamps,
  },
  (t) => [uniqueIndex('unmatched_locations_uq').on(t.entityType, t.entityId)],
);
