import { describe, expect, it } from 'vitest';
import {
  normalizeName,
  resolveLocation,
  splitProviderCity,
  stadiumTypeFor,
} from '../src/ingestion/location';

describe('localização', () => {
  it('normaliza nomes com acento e pontuação', () => {
    expect(normalizeName('  São Paulo ')).toBe('sao paulo');
    expect(normalizeName('Goiânia')).toBe('goiania');
    expect(normalizeName('Vasco DA Gama')).toBe('vasco da gama');
  });

  it('separa cidade e estado no formato da API-Football', () => {
    expect(splitProviderCity('Rio de Janeiro, Rio de Janeiro')).toEqual({
      city: 'Rio de Janeiro',
      region: 'Rio de Janeiro',
    });
    expect(splitProviderCity('Santos')).toEqual({ city: 'Santos', region: null });
    expect(splitProviderCity('  ')).toBeNull();
  });

  it('segue o fallback estádio → cidade → clube → nenhum', () => {
    const city = { lat: -22.9, lng: -43.2 };
    expect(resolveLocation(null, city, null)).toEqual({ source: 'CITY', ...city });
    expect(resolveLocation({ lat: 1, lng: 2 }, city, null).source).toBe('STADIUM');
    expect(resolveLocation(null, null, null)).toEqual({ source: 'NONE', lat: null, lng: null });
  });

  it('classifica o porte do estádio', () => {
    expect(stadiumTypeFor(21_880)).toBe('MEDIUM');
    expect(stadiumTypeFor(66_000)).toBe('ARENA');
    expect(stadiumTypeFor(null)).toBe('MEDIUM');
  });
});
