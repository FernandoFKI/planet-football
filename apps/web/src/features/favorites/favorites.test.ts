import { beforeEach, describe, expect, it } from 'vitest';
import type { ClubSummaryDTO } from '@pf/shared';
import { resetFavoritesCache, toggleFavorite } from './favorites';

const club = (id: number): ClubSummaryDTO => ({
  id,
  name: `Clube ${id}`,
  shortName: null,
  logoUrl: null,
  primaryColor: '#000000',
  secondaryColor: null,
  textColor: null,
});

// os testes rodam no Node: um localStorage em memória basta
const memory = new Map<string, string>();
const localStorage = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  clear: () => memory.clear(),
};
(globalThis as unknown as { window: unknown }).window = { localStorage };

const stored = () =>
  JSON.parse(localStorage.getItem('pf:favorite-clubs') ?? '[]') as { id: number }[];

describe('favoritos', () => {
  beforeEach(() => {
    localStorage.clear();
    resetFavoritesCache();
  });

  it('segue e deixa de seguir, com o mais recente primeiro', () => {
    toggleFavorite(club(1));
    toggleFavorite(club(2));
    expect(stored().map((c) => c.id)).toEqual([2, 1]);
    toggleFavorite(club(1));
    expect(stored().map((c) => c.id)).toEqual([2]);
  });

  it('ignora dado corrompido no navegador', () => {
    localStorage.setItem('pf:favorite-clubs', '{nada');
    resetFavoritesCache();
    toggleFavorite(club(3));
    expect(stored().map((c) => c.id)).toEqual([3]);
  });
});
