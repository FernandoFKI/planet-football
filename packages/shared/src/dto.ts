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

/** País com estádios na base (navegação sem o globo). */
export interface CountryWithStadiumsDTO {
  code: string;
  iso2: string | null;
  name: string;
  stadiumCount: number;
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
  /** País do estádio (código do seed, ex.: "GB"); null sem cidade conhecida. */
  countryCode: string | null;
  /** STADIUM = coordenada do próprio estádio; CITY = centro da cidade (aproximada). */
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
    | (MatchSummaryDTO['stadium'] & {
        cityName: string | null;
        regionId: string | null;
        countryCode: string | null;
        /** Fuso da cidade (IANA, ex.: "Europe/London"), para o horário local do jogo. */
        timeZone: string | null;
      })
    | null;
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
export type StandingZone =
  'TOP' | 'TOP_QUALIFYING' | 'SECOND' | 'THIRD' | 'RELEGATION_PLAYOFF' | 'RELEGATION';

export interface StandingZoneInfo {
  zone: StandingZone;
  /** Nome curto na legenda, ex.: "Champions League". */
  label: string;
  /** Frase, ex.: "na zona da Champions League". */
  text: string;
  from: number;
  to: number;
}

/** Tipo da competição no site (agrupa menus e filtros). */
export type CompetitionKind = 'LEAGUE' | 'CUP' | 'STATE' | 'CONTINENTAL';

export interface CompetitionSummaryDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  matchCount: number;
  /** País (null nas continentais). */
  country: { code: string; name: string } | null;
  kind: CompetitionKind;
  /** Divisão (1 = principal); null em copas e estaduais. */
  tier: number | null;
}

/** Situação das regras da temporada (faixas e desempate) no regulamento. */
export interface CompetitionRulesDTO {
  /** false: alguma regra está "a confirmar" ou só em fonte secundária (a tela avisa). */
  confirmed: boolean;
  /** Avisos (o que ficou de fora, o que falta conferir). */
  notes: string[];
  /** De onde as regras vieram (links e documentos). */
  sources: string[];
}

export interface CompetitionDTO {
  id: number;
  name: string;
  logoUrl: string | null;
  country: { code: string; name: string } | null;
  type: 'LEAGUE' | 'CUP' | 'INTERNATIONAL';
  kind: CompetitionKind;
  /**
   * Países (ISO alfa-2) dos clubes da temporada mostrada, nas continentais: o
   * globo destaca esses países. Vazio nas nacionais.
   */
  countries: string[];
  /** Regras da temporada mostrada. */
  rules: CompetitionRulesDTO;
  seasons: string[];
  /** Nome de exibição de cada temporada ("2024" ou "2024/25"). */
  seasonLabels: Record<string, string>;
  /** Temporada mostrada por padrão (a mais recente com partidas). */
  currentSeason: string | null;
  /** Fases que a temporada atual tem: decide as abas (Tabela ou Grupos e Mata-mata). */
  stages: { league: boolean; groups: boolean; knockout: boolean };
}

export interface StandingsDTO {
  season: string;
  /** Partidas encerradas consideradas. */
  matchesCounted: number;
  rows: StandingRowDTO[];
  zones: StandingZoneInfo[];
  /** Critérios de desempate desta liga, em texto ("pontos, confronto direto, saldo…"). */
  tiebreakNote?: string;
  /**
   * Tabelas por grupo ou conferência quando o grupo vem do provedor e conta
   * todos os jogos do clube (Paulistão, Mineiro, MLS). Vazio nas outras.
   */
  groups?: GroupTableDTO[];
  groupZones?: StandingZoneInfo[];
  /** "Grupo" ou "Conferência". */
  groupLabel?: string;
  rules?: CompetitionRulesDTO;
}

/** Copa (Libertadores): tabelas dos grupos e confrontos do mata-mata. */
export interface CupStagesDTO {
  season: string;
  groups: GroupTableDTO[];
  /** Faixas de cada grupo (1º e 2º às oitavas...). */
  groupZones: StandingZoneInfo[];
  tiebreakNote: string;
  knockout: KnockoutRoundDTO[];
  /** Como o mata-mata é decidido nesta competição (agregado, pênaltis, jogo único…). */
  knockoutNote: string;
}

export interface GroupTableDTO {
  /** "Grupo A"; sem o nome oficial na base, "Grupo 1", "Grupo 2"... */
  name: string;
  provisional: boolean;
  rows: StandingRowDTO[];
}

export interface KnockoutRoundDTO {
  /** "Oitavas de final", "Final", "Primeira fase"... */
  round: string;
  ties: KnockoutTieDTO[];
}

export interface KnockoutTieDTO {
  /** Mandante do primeiro jogo. */
  teamA: ClubSummaryDTO;
  teamB: ClubSummaryDTO;
  /** Jogos do confronto (ida e volta, ou jogo único), do primeiro ao último. */
  legs: MatchSummaryDTO[];
  /** Agregado [A, B] dos jogos encerrados; null antes do primeiro jogo. */
  aggregate: [number, number] | null;
  /** Pênaltis do último jogo [A, B]. */
  penalties: [number, number] | null;
  /** Quem passou (null enquanto falta jogo). */
  winnerId: number | null;
  /** Série melhor de N (MLS): `aggregate` conta jogos vencidos, não gols. */
  series?: boolean;
  /** Classificado pela regra do empate (visitante ou melhor campanha), sem pênaltis. */
  decidedBy?: 'away' | 'betterPlaced' | null;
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
  /** Lista oficial sem algum jogador porque a fonte tem dados inconsistentes dele. */
  partial?: boolean;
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

// ─────────────── minijogos ───────────────

/** "Que estádio é este?": o estádio sem o nome e quatro clubes para escolher. */
export interface StadiumQuizItemDTO {
  stadium: {
    id: number;
    /** Revelado só depois da resposta. */
    name: string;
    capacity: number | null;
    cityName: string | null;
    countryName: string | null;
    stadiumType: StadiumType;
    hasRoof: boolean;
  };
  /** Cores do clube da casa, que pintam as arquibancadas do desenho. */
  colors: { primary: string | null; secondary: string | null };
  answerId: number;
  options: ClubSummaryDTO[];
}

/** Uma rodada do sorteio: o clube que o dado tirou e jogadores dele para escolher. */
export interface DraftRoundDTO {
  club: ClubSummaryDTO;
  /** Temporada dos números ("2024/25"). */
  seasonLabel: string | null;
  players: SquadPlayerDTO[];
}

export interface DraftDTO {
  rounds: DraftRoundDTO[];
  /** Adversários da campanha, com pontos por jogo nas partidas encerradas da base. */
  opponents: { club: ClubSummaryDTO; pointsPerGame: number | null }[];
}
