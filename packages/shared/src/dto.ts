/** Contratos da API REST (ARCHITECTURE.md §14). Datas sempre ISO 8601 em UTC. */

export type MatchStatus =
  'SCHEDULED' | 'LIVE' | 'HALFTIME' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'SUSPENDED';

export type LocationSource = 'STADIUM' | 'CITY' | 'CLUB' | 'NONE';
export type StadiumType = 'SMALL' | 'MEDIUM' | 'LARGE' | 'ARENA';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Located extends GeoPoint {
  source: LocationSource;
}

export interface CountryDTO {
  code: string;
  iso2: string | null;
  name: string;
  geoKey: string;
  centroid: GeoPoint;
}

export interface RegionDTO {
  /** ISO 3166-2, ex.: "BR-SP". */
  id: string;
  code: string;
  name: string;
  centroid: GeoPoint;
  stadiumCount: number;
}

export interface ClubSummaryDTO {
  id: number;
  name: string;
  shortName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  textColor: string | null;
}

export interface StadiumSummaryDTO {
  id: number;
  name: string;
  capacity: number | null;
  cityName: string | null;
  regionId: string | null;
  location: Located | null;
  /** Clubes que mandam jogos aqui (primeiro = principal). */
  clubs: ClubSummaryDTO[];
}

export interface StadiumDTO extends StadiumSummaryDTO {
  stadiumType: StadiumType;
  tiers: number;
  hasRoof: boolean;
  modelUrl: string | null;
  regionName: string | null;
  country: { code: string; name: string } | null;
}

export interface MatchSummaryDTO {
  id: number;
  status: MatchStatus;
  minute: number | null;
  extraMinute: number | null;
  scheduledAtUtc: string;
  home: ClubSummaryDTO;
  away: ClubSummaryDTO;
  homeScore: number | null;
  awayScore: number | null;
  competition: { id: number; name: string; logoUrl: string | null };
  season: string;
  round: string | null;
  stadium: { id: number; name: string } | null;
  location: Located | null;
}

export type MatchDTO = MatchSummaryDTO & {
  stadium:
    (MatchSummaryDTO['stadium'] & { cityName: string | null; regionId: string | null }) | null;
  homePenalties: number | null;
  awayPenalties: number | null;
  startedAtUtc: string | null;
  finishedAtUtc: string | null;
};

export interface ClubDTO extends ClubSummaryDTO {
  country: { code: string; name: string };
  cityName: string | null;
  stadiums: StadiumSummaryDTO[];
}

export interface ClubDetailDTO extends ClubDTO {
  recentMatches: MatchSummaryDTO[];
  /** Posição e números na liga mais recente em que o clube jogou (null em copas ou sem dados). */
  campaign: ClubCampaignDTO | null;
}

export interface ClubCampaignDTO {
  competition: { id: number; name: string; logoUrl: string | null };
  season: string;
  /** "2024" ou "2024/25". */
  seasonLabel: string;
  totalTeams: number;
  row: StandingRowDTO;
}

/** Histórico entre os dois clubes de uma partida, do ponto de vista do mandante dela. */
export interface HeadToHeadDTO {
  played: number;
  homeWins: number;
  draws: number;
  awayWins: number;
  homeGoals: number;
  awayGoals: number;
  /** Encontros anteriores encerrados, do mais recente ao mais antigo. */
  matches: MatchSummaryDTO[];
}

export interface SearchResultDTO {
  query: string;
  clubs: ClubSummaryDTO[];
  players: PlayerSummaryDTO[];
  stadiums: StadiumSummaryDTO[];
  competitions: { id: number; name: string; logoUrl: string | null }[];
  regions: (Omit<RegionDTO, 'stadiumCount'> & { countryCode: string })[];
  countries: CountryDTO[];
}

// ─────────────── detalhes da partida ───────────────

export type EventType =
  | 'GOAL'
  | 'OWN_GOAL'
  | 'PENALTY_GOAL'
  | 'MISSED_PENALTY'
  | 'YELLOW'
  | 'SECOND_YELLOW'
  | 'RED'
  | 'SUBSTITUTION'
  | 'VAR';

export interface PersonRef {
  id: number;
  name: string;
}

export interface MatchEventDTO {
  id: number;
  type: EventType;
  detail: string | null;
  minute: number;
  extraMinute: number | null;
  status: 'VALID' | 'CORRECTED' | 'CANCELLED';
  /** Lado beneficiado (no gol contra, quem ganhou o gol). */
  side: 'home' | 'away' | null;
  player: PersonRef | null;
  /** Assistência; na substituição, quem entra. */
  assist: PersonRef | null;
}

export interface MatchStatDTO {
  statType: string;
  home: number | null;
  away: number | null;
}

export interface LineupPlayerDTO {
  playerId: number;
  name: string;
  number: number | null;
  position: string | null;
  /** "linha:coluna"; linha 1 = goleiro. */
  grid: string | null;
}

export interface LineupDTO {
  team: ClubSummaryDTO;
  formation: string | null;
  coachName: string | null;
  kitPrimaryColor: string | null;
  kitNumberColor: string | null;
  starters: LineupPlayerDTO[];
  substitutes: LineupPlayerDTO[];
}

export interface MatchLineupsDTO {
  home: LineupDTO | null;
  away: LineupDTO | null;
}

// ─────────────── competição ───────────────

export type FormResult = 'W' | 'D' | 'L';

export interface StandingRowDTO {
  position: number;
  club: ClubSummaryDTO;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Últimos 5 resultados, do mais antigo ao mais recente. */
  form: FormResult[];
  /** Faixa da tabela (nível), quando a competição define. */
  zone: StandingZone | null;
  /** Frase da faixa, ex.: "na zona da Champions League". */
  zoneText: string | null;
}

/**
 * Nível da faixa na tabela; o nome vem de cada liga (Libertadores, Champions
 * League, Sul-Americana, Europa League, Conference League, acesso...).
 */
export type StandingZone = 'TOP' | 'TOP_QUALIFYING' | 'SECOND' | 'THIRD' | 'RELEGATION';

export interface StandingZoneInfo {
  zone: StandingZone;
  /** Nome curto na legenda, ex.: "Champions League". */
  label: string;
  /** Frase, ex.: "na zona da Champions League". */
  text: string;
  from: number;
  to: number;
}

export interface CompetitionSummaryDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  matchCount: number;
}

export interface CompetitionDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  country: { code: string; name: string } | null;
  type: 'LEAGUE' | 'CUP' | 'INTERNATIONAL';
  seasons: string[];
  /** Nome de exibição de cada temporada ("2024" ou "2024/25"). */
  seasonLabels: Record<string, string>;
  /** Temporada mostrada por padrão (a mais recente com partidas). */
  currentSeason: string | null;
}

export interface StandingsDTO {
  season: string;
  /** Partidas encerradas consideradas. */
  matchesCounted: number;
  rows: StandingRowDTO[];
  zones: StandingZoneInfo[];
}

export interface RoundsDTO {
  season: string;
  rounds: string[];
  /** Rodada sugerida: a primeira com partida não encerrada, ou a última. */
  current: string | null;
}

/** Quantas partidas há num dia (calendário da agenda). `date` é o dia no fuso pedido. */
export interface MatchDayDTO {
  date: string;
  count: number;
  live: number;
}

export type PlayerPosition = 'GK' | 'DF' | 'MF' | 'FW';

export interface PlayerTotalsDTO {
  /** Jogos em que entrou em campo (titular ou vindo do banco). */
  appearances: number;
  starts: number;
  goals: number;
  penaltyGoals: number;
  ownGoals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

export interface PlayerMatchDTO {
  match: MatchSummaryDTO;
  /** Por qual clube jogou nessa partida. */
  clubId: number | null;
  started: boolean;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

export interface PlayerDTO {
  id: number;
  name: string;
  position: PlayerPosition | null;
  /** Número da camisa na partida importada mais recente. */
  number: number | null;
  nationality: { code: string; name: string } | null;
  photoUrl: string | null;
  /** Clubes pelos quais aparece nas partidas importadas, do mais recente ao mais antigo. */
  clubs: ClubSummaryDTO[];
  /** Somados só nas partidas importadas com detalhes (não é a temporada inteira). */
  totals: PlayerTotalsDTO;
  /** Partidas importadas em que participou, da mais recente para a mais antiga. */
  matches: PlayerMatchDTO[];
  /** Números oficiais da temporada, quando o jogador está na lista do provedor. */
  official: PlayerOfficialSeasonDTO[];
}

export interface PlayerSummaryDTO {
  id: number;
  name: string;
  club: ClubSummaryDTO | null;
}

export interface LeaderRowDTO {
  player: PersonRef;
  /** Foto do jogador (/api/media/players/<id do provedor>.png); null se não houver. */
  photoUrl: string | null;
  club: ClubSummaryDTO | null;
  value: number;
  /** Só na artilharia: quantos foram de pênalti. */
  penalties?: number;
  /** Jogos na temporada (só na lista oficial). */
  appearances?: number | null;
}

/**
 * De onde vêm os números: `official` = lista do provedor (ex.: API-Football);
 * `events` = contados pelos lances das partidas com detalhes importados.
 */
export type LeadersSource = 'official' | 'events';

export interface CompetitionLeadersDTO {
  season: string;
  source: LeadersSource;
  /** Nome do provedor da lista oficial, para citar a fonte ("API-Football"). */
  provider: string | null;
  /** Em `events`: quantas partidas da temporada têm lances importados. */
  matchesWithEvents: number | null;
  scorers: LeaderRowDTO[];
  assists: LeaderRowDTO[];
}

/** Números oficiais do jogador numa temporada (artilharia/assistências do provedor). */
export interface PlayerOfficialSeasonDTO {
  competition: { id: number; name: string };
  season: string;
  /** "2024" ou "2024/25". */
  seasonLabel: string;
  provider: string;
  goals: number | null;
  assists: number | null;
  appearances: number | null;
}

export interface SquadPlayerDTO {
  player: PersonRef;
  position: PlayerPosition | null;
  /** Camisa mais usada pelo clube. */
  number: number | null;
  appearances: number;
  starts: number;
  goals: number;
  assists: number;
}

export interface ClubSquadDTO {
  /** Temporada considerada (a da partida mais recente do clube). */
  season: string | null;
  seasonLabel: string | null;
  players: SquadPlayerDTO[];
}
