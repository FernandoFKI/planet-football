import type {
  ApiError,
  ClubDetailDTO,
  HeadToHeadDTO,
  ClubSquadDTO,
  PlayerDTO,
  CompetitionLeadersDTO,
  MatchDayDTO,
  CompetitionDTO,
  CompetitionSummaryDTO,
  CountryWithStadiumsDTO,
  DraftDTO,
  StadiumQuizItemDTO,
  CupStagesDTO,
  RoundsDTO,
  StandingsDTO,
  MatchDTO,
  MatchEventDTO,
  MatchLineupsDTO,
  MatchStatDTO,
  MatchSummaryDTO,
  RegionDTO,
  SearchResultDTO,
  StadiumDTO,
  StadiumSummaryDTO,
} from '@pf/shared';

/** Erro da API com o código estável do backend (ex.: NOT_FOUND). */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Filtro de competição da agenda (vazio = todas). */
const comp = (id?: number | null) => (id ? `&competition=${id}` : '');

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiRequestError(0, 'OFFLINE', 'Não foi possível falar com o servidor.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null;
    // O proxy do Vite responde 500/502 sem corpo quando a API está desligada.
    if (!body?.error) throw new ApiRequestError(res.status, 'OFFLINE', 'O servidor não respondeu.');
    throw new ApiRequestError(res.status, body.error.code, body.error.message);
  }
  return (await res.json()) as T;
}

export const api = {
  regions: (country: string, s?: AbortSignal) =>
    get<RegionDTO[]>(`/countries/${country}/regions`, s),
  countryStadiums: (country: string, s?: AbortSignal) =>
    get<StadiumSummaryDTO[]>(`/countries/${country}/stadiums`, s),
  regionStadiums: (regionId: string, s?: AbortSignal) =>
    get<StadiumSummaryDTO[]>(`/regions/${regionId}/stadiums`, s),
  stadium: (id: number, s?: AbortSignal) => get<StadiumDTO>(`/stadiums/${id}`, s),
  stadiumMatches: (id: number, s?: AbortSignal) =>
    get<MatchSummaryDTO[]>(`/stadiums/${id}/matches`, s),
  club: (id: number, s?: AbortSignal) => get<ClubDetailDTO>(`/clubs/${id}`, s),
  player: (id: number, s?: AbortSignal) => get<PlayerDTO>(`/players/${id}`, s),
  clubSquad: (id: number, s?: AbortSignal) => get<ClubSquadDTO>(`/clubs/${id}/squad`, s),
  leaders: (id: number, season: string, s?: AbortSignal) =>
    get<CompetitionLeadersDTO>(
      `/competitions/${id}/leaders?season=${encodeURIComponent(season)}`,
      s,
    ),
  match: (id: number, s?: AbortSignal) => get<MatchDTO>(`/matches/${id}`, s),
  matchEvents: (id: number, s?: AbortSignal) => get<MatchEventDTO[]>(`/matches/${id}/events`, s),
  matchStatistics: (id: number, s?: AbortSignal) =>
    get<MatchStatDTO[]>(`/matches/${id}/statistics`, s),
  matchLineups: (id: number, s?: AbortSignal) => get<MatchLineupsDTO>(`/matches/${id}/lineups`, s),
  headToHead: (id: number, s?: AbortSignal) => get<HeadToHeadDTO>(`/matches/${id}/head-to-head`, s),
  live: (s?: AbortSignal) => get<MatchSummaryDTO[]>('/matches/live', s),
  matchesOnDate: (date: string, offset: number, s?: AbortSignal, competition?: number | null) =>
    get<MatchSummaryDTO[]>(`/matches?date=${date}&offset=${offset}${comp(competition)}`, s),
  matchDays: (
    from: string,
    to: string,
    offset: number,
    s?: AbortSignal,
    competition?: number | null,
  ) =>
    get<MatchDayDTO[]>(
      `/matches/days?from=${from}&to=${to}&offset=${offset}${comp(competition)}`,
      s,
    ),
  nearestMatchDay: (date: string, offset: number, s?: AbortSignal, competition?: number | null) =>
    get<{ date: string | null }>(
      `/matches/nearest-day?date=${date}&offset=${offset}${comp(competition)}`,
      s,
    ),
  minigameMatches: (n: number, s?: AbortSignal) =>
    get<MatchSummaryDTO[]>(`/minigames/matches?n=${n}`, s),
  minigameStadiums: (n: number, s?: AbortSignal) =>
    get<StadiumQuizItemDTO[]>(`/minigames/stadiums?n=${n}`, s),
  minigameDraft: (s?: AbortSignal) => get<DraftDTO>('/minigames/draft', s),
  countriesWithStadiums: (s?: AbortSignal) =>
    get<CountryWithStadiumsDTO[]>('/countries/with-stadiums', s),
  competitions: (s?: AbortSignal) => get<CompetitionSummaryDTO[]>('/competitions', s),
  competition: (id: number, s?: AbortSignal) => get<CompetitionDTO>(`/competitions/${id}`, s),
  stages: (id: number, season: string, s?: AbortSignal) =>
    get<CupStagesDTO>(`/competitions/${id}/stages?season=${encodeURIComponent(season)}`, s),
  standings: (id: number, season: string, s?: AbortSignal) =>
    get<StandingsDTO>(`/competitions/${id}/standings?season=${encodeURIComponent(season)}`, s),
  rounds: (id: number, season: string, s?: AbortSignal) =>
    get<RoundsDTO>(`/competitions/${id}/rounds?season=${encodeURIComponent(season)}`, s),
  competitionMatches: (id: number, season: string, round: string, s?: AbortSignal) =>
    get<MatchSummaryDTO[]>(
      `/competitions/${id}/matches?season=${encodeURIComponent(season)}&round=${encodeURIComponent(round)}`,
      s,
    ),
  search: (q: string, s?: AbortSignal) =>
    get<SearchResultDTO>(`/search?q=${encodeURIComponent(q)}`, s),
};
