/** Validação de entrada e busca (sem banco). */
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { isoDate } from '../src/controllers/football.controller';
import { escapeLike } from '../src/services/football.service';

describe('datas da agenda', () => {
  it('aceita só datas que existem no calendário', () => {
    expect(isoDate.safeParse('2024-06-23').success).toBe(true);
    expect(isoDate.safeParse('2024-02-29').success).toBe(true); // bissexto
    for (const bad of ['2024-13-45', '2023-02-29', '2024-04-31', '2024-00-10', '24-06-23'])
      expect(isoDate.safeParse(bad).success, bad).toBe(false);
  });

  it('a rota responde 400 (antes respondia 200 vazio)', async () => {
    const app = createApp({ rateLimits: null });
    const res = await request(app).get('/api/matches?date=2024-13-45');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/data inexistente/);
  });
});

describe('busca com curingas do LIKE', () => {
  it('% _ e \\ viram texto comum', () => {
    expect(escapeLike('%%')).toBe('\\%\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('c:\\x')).toBe('c:\\\\x');
    expect(escapeLike('São Paulo')).toBe('São Paulo');
  });
});
