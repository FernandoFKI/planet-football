import { Router } from 'express';
import * as c from '../controllers/football.controller';
import { handle } from '../http/errors';

/** Rotas REST (ARCHITECTURE.md §14). */
export const routes = Router();

routes.get('/health', handle(c.health));

routes.get('/countries', handle(c.countries));
routes.get('/countries/with-stadiums', handle(c.countriesWithStadiums));
routes.get('/countries/:code/regions', handle(c.countryRegions));
routes.get('/countries/:code/stadiums', handle(c.countryStadiums));
routes.get('/regions/:id/stadiums', handle(c.regionStadiums));

routes.get('/stadiums/:id', handle(c.stadium));
routes.get('/stadiums/:id/matches', handle(c.stadiumMatches));
routes.get('/clubs/:id', handle(c.club));
routes.get('/clubs/:id/squad', handle(c.clubSquad));
routes.get('/competitions', handle(c.competitions));
routes.get('/competitions/:id', handle(c.competition));
routes.get('/competitions/:id/standings', handle(c.competitionStandings));
routes.get('/competitions/:id/rounds', handle(c.competitionRounds));
routes.get('/competitions/:id/stages', handle(c.competitionStages));
routes.get('/competitions/:id/matches', handle(c.competitionMatches));
routes.get('/competitions/:id/leaders', handle(c.competitionLeaders));
routes.get('/players/:id', handle(c.player));

routes.get('/matches/live', handle(c.liveMatches));
routes.get('/matches/days', handle(c.matchDays));
routes.get('/matches/nearest-day', handle(c.nearestMatchDay));
routes.get('/matches', handle(c.matchesOnDate));
routes.get('/matches/:id', handle(c.match));
routes.get('/matches/:id/events', handle(c.matchEvents));
routes.get('/matches/:id/statistics', handle(c.matchStatistics));
routes.get('/matches/:id/lineups', handle(c.matchLineups));
routes.get('/matches/:id/head-to-head', handle(c.matchHeadToHead));

routes.get('/media/:kind/:file', handle(c.media));

routes.get('/search', handle(c.search));

routes.get('/minigames/matches', handle(c.minigameMatches));
routes.get('/minigames/stadiums', handle(c.minigameStadiums));
routes.get('/minigames/draft', handle(c.minigameDraft));
