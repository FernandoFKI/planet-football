/**
 * Testes de integração das rotas REST contra o banco de seed.
 * Precisam de DATABASE_URL no .env e de `npm run db:reset` antes.
 * Sem banco configurado, são ignorados (os testes de unidade continuam rodando).
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { MatchDTO, RegionDTO, StadiumDTO } from '@pf/shared';
import { createApp } from '../src/app';
import { closeDb, getDb } from '../src/db/client';
import { isKnownMedia } from '../src/repositories/media.repository';
import { dbTestsEnabled } from './dbGate';

// sem limite de pedidos: a suíte faz muitos seguidos do mesmo IP (o limite tem teste próprio)
const app = createApp({ rateLimits: null });

describe.skipIf(!dbTestsEnabled)('API REST (banco de seed)', () => {
  afterAll(closeDb);

  it('lista países com nome em português', async () => {
    const res = await request(app).get('/api/countries');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(150);
    expect(res.body.find((c: { code: string }) => c.code === 'BR').name).toBe('Brasil');
  });

  it('lista os estados com a contagem de estádios', async () => {
    const res = await request(app).get('/api/countries/br/regions');
    expect(res.status).toBe(200);
    const regions = res.body as RegionDTO[];
    expect(regions).toHaveLength(27);
    expect(regions.find((r) => r.id === 'BR-RJ')!.stadiumCount).toBe(1);
    expect(regions.find((r) => r.id === 'BR-SP')!.stadiumCount).toBe(0);
  });

  it('acha São Januário no Rio, com coordenada do catálogo e clube da casa', async () => {
    const list = await request(app).get('/api/regions/BR-RJ/stadiums');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].location.source).toBe('STADIUM');
    expect(list.body[0].clubs[0].name).toBe('Vasco da Gama');

    const detail = await request(app).get(`/api/stadiums/${list.body[0].id}`);
    const stadium = detail.body as StadiumDTO;
    expect(stadium.name).toBe('São Januário');
    expect(stadium.capacity).toBe(21880);
    expect(stadium.regionName).toBe('Rio de Janeiro');
    expect(stadium.clubs.map((c) => c.name)).toEqual(['Vasco da Gama']);
  });

  it('devolve a partida com placar do provedor e horário em UTC', async () => {
    const list = await request(app).get('/api/matches?date=2024-06-23');
    expect(list.body).toHaveLength(1);

    const res = await request(app).get(`/api/matches/${list.body[0].id}`);
    const match = res.body as MatchDTO;
    expect(match.status).toBe('FINISHED');
    expect([match.homeScore, match.awayScore]).toEqual([4, 1]);
    expect(match.home.name).toBe('Vasco da Gama');
    expect(match.scheduledAtUtc).toBe('2024-06-23T00:30:00.000Z');
    expect(match.stadium?.regionId).toBe('BR-RJ');
  });

  it('busca ignorando acentos e maiúsculas', async () => {
    const res = await request(app).get('/api/search?q=sao');
    expect(res.status).toBe(200);
    expect(res.body.clubs.map((c: { name: string }) => c.name)).toContain('São Paulo');
    expect(res.body.stadiums[0].name).toBe('São Januário');
    expect(res.body.regions.map((r: { id: string }) => r.id)).toContain('BR-SP');
  });

  it('detalhes da partida: eventos, estatísticas e escalações', async () => {
    const [m] = (await request(app).get('/api/matches?date=2024-06-23')).body;

    const events = (await request(app).get(`/api/matches/${m.id}/events`)).body;
    expect(events).toHaveLength(19);
    expect(events[0]).toMatchObject({ type: 'GOAL', minute: 10, side: 'away' });
    expect(events[0].player.name).toBe('André Silva');
    const own = events.find((e: { type: string }) => e.type === 'OWN_GOAL');
    expect(own.side).toBe('home'); // gol contra a favor do Vasco

    const stats = (await request(app).get(`/api/matches/${m.id}/statistics`)).body;
    expect(stats[0]).toEqual({ statType: 'possession', home: 41, away: 59 });

    const lineups = (await request(app).get(`/api/matches/${m.id}/lineups`)).body;
    expect(lineups.home.formation).toBe('4-2-3-1');
    expect(lineups.home.starters).toHaveLength(11);
    expect(lineups.away.team.name).toBe('São Paulo');
  });

  it('clube traz a campanha na liga e o confronto direto da partida', async () => {
    const club = await request(app).get('/api/clubs/1');
    expect(club.status).toBe(200);
    expect(club.body.campaign).toMatchObject({
      season: '2024',
      row: { position: 1, played: 1, wins: 1, points: 3 },
    });
    const h2h = await request(app).get('/api/matches/1/head-to-head');
    expect(h2h.status).toBe(200);
    // o seed só tem esta partida: não há encontros anteriores
    expect(h2h.body).toMatchObject({ played: 0, homeWins: 0, matches: [] });
  });

  it('agenda: dias com jogo no fuso de Brasília e dia mais próximo', async () => {
    // a partida do seed é às 00h30 UTC do dia 23: em Brasília, dia 22
    const days = await request(app).get(
      '/api/matches/days?from=2024-06-01&to=2024-06-30&offset=-180',
    );
    expect(days.status).toBe(200);
    expect(days.body).toEqual([{ date: '2024-06-22', count: 1, live: 0 }]);
    const onDay = await request(app).get('/api/matches?date=2024-06-22&offset=-180');
    expect(onDay.body).toHaveLength(1);
    const near = await request(app).get('/api/matches/nearest-day?date=2026-10-21&offset=-180');
    expect(near.body).toEqual({ date: '2024-06-22' });
    const tooLong = await request(app).get('/api/matches/days?from=2024-01-01&to=2024-12-31');
    expect(tooLong.status).toBe(400);
  });

  it('elenco do clube e jogador com foto pelo ID do provedor', async () => {
    const squad = await request(app).get('/api/clubs/1/squad');
    expect(squad.status).toBe(200);
    expect(squad.body.season).toBe('2024');
    expect(squad.body.players.length).toBeGreaterThanOrEqual(11);
    expect(squad.body.players[0].position).toBe('GK');
    const scorer = squad.body.players.find((p: { goals: number }) => p.goals > 0);
    expect(scorer.appearances).toBeGreaterThan(0);
    const player = await request(app).get(`/api/players/${scorer.player.id}`);
    expect(player.body.photoUrl).toMatch(/^\/api\/media\/players\/\d+\.png$/);
    expect(player.body.totals.goals).toBe(scorer.goals);
  });

  it('escudos passam pela nossa API', async () => {
    const [m] = (await request(app).get('/api/matches?date=2024-06-23')).body;
    expect(m.home.logoUrl).toBe('/api/media/teams/133.png');
    const bad = await request(app).get('/api/media/qualquer/1.png');
    expect(bad.status).toBe(400);
  });

  it('ao vivo vazio é uma lista, não erro', async () => {
    const res = await request(app).get('/api/matches/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('erros no formato padrão', async () => {
    const missing = await request(app).get('/api/matches/999999');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const bad = await request(app).get('/api/matches/abc');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BAD_REQUEST');

    const short = await request(app).get('/api/search?q=a');
    expect(short.status).toBe(400);
  });

  // regressão: no MySQL 8 e no TiDB (ONLY_FULL_GROUP_BY) o quiz de estádio dava 500
  it('minijogos respondem com o seed', async () => {
    const quiz = await request(app).get('/api/minigames/stadiums?n=3');
    expect(quiz.status).toBe(200);
    expect(quiz.body[0].stadium.name).toBe('São Januário');
    expect(quiz.body[0].options.map((c: { id: number }) => c.id)).toContain(quiz.body[0].answerId);
    for (const path of ['/api/minigames/matches?n=2', '/api/minigames/draft'])
      expect((await request(app).get(path)).status).toBe(200);
  });

  it('busca: % e _ são letras comuns, não curingas', async () => {
    for (const q of ['%%', '__', '\\\\']) {
      const res = await request(app).get('/api/search').query({ q });
      expect(res.status, q).toBe(200);
      // a resposta devolve o texto buscado, sem o escape interno do LIKE
      expect(res.body.query, q).toBe(q);
      expect(res.body.clubs, q).toEqual([]);
      expect(res.body.countries, q).toEqual([]);
      expect(res.body.stadiums, q).toEqual([]);
    }
  });

  it('mídia: só ids que o banco conhece vão à CDN', async () => {
    const db = getDb();
    expect(await isKnownMedia(db, 'teams', '133')).toBe(true); // Vasco do seed
    expect(await isKnownMedia(db, 'teams', '987654321')).toBe(false);
    expect(await isKnownMedia(db, 'players', '987654321')).toBe(false);

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      for (const kind of ['teams', 'leagues', 'players']) {
        const res = await request(app).get(`/api/media/${kind}/987654321.png?s=64`);
        expect(res.status).toBe(404);
        expect(res.headers['cache-control']).toBe('no-store');
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('minijogos: o sorteio sai das listas guardadas e continua válido', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const quiz = await request(app).get('/api/minigames/stadiums?n=2');
      expect(quiz.status).toBe(200);
      for (const q of quiz.body) {
        const ids = q.options.map((c: { id: number }) => c.id);
        expect(ids).toContain(q.answerId);
        expect(new Set(ids).size).toBe(ids.length);
      }
      const matches = await request(app).get('/api/minigames/matches?n=3');
      expect(matches.status).toBe(200);
      for (const m of matches.body) expect(m.status).toBe('FINISHED');
      seen.add(matches.body.map((m: { id: number }) => m.id).join(','));
      const draft = await request(app).get('/api/minigames/draft');
      expect(draft.status).toBe(200);
      expect(draft.body.rounds.length).toBeGreaterThan(0);
      expect(draft.body.rounds[0].players.length).toBeGreaterThan(0);
    }
  });
});
