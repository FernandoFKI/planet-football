import { describe, expect, it } from 'vitest';
import { navSection, parseAppPath } from './routes';

describe('parseAppPath', () => {
  it('reconhece os níveis do globo', () => {
    expect(parseAppPath('/')).toEqual({ page: 'explore', level: 'planet' });
    expect(parseAppPath('/country/br')).toEqual({
      page: 'explore',
      level: 'country',
      countryCode: 'BR',
    });
    expect(parseAppPath('/region/BR-SP/')).toEqual({
      page: 'explore',
      level: 'region',
      countryCode: 'BR',
      regionId: 'BR-SP',
    });
  });

  it('reconhece páginas de entidade e listas', () => {
    expect(parseAppPath('/stadium/12')).toEqual({ page: 'stadium', id: 12 });
    expect(parseAppPath('/stadium/12/3d')).toEqual({ page: 'stadium3d', id: 12 });
    expect(parseAppPath('/match/1')).toEqual({ page: 'match', id: 1 });
    expect(parseAppPath('/club/7')).toEqual({ page: 'club', id: 7 });
    expect(parseAppPath('/player/9')).toEqual({ page: 'player', id: 9 });
    expect(parseAppPath('/live')).toEqual({ page: 'live' });
    expect(parseAppPath('/agenda')).toEqual({ page: 'agenda' });
    expect(parseAppPath('/search')).toEqual({ page: 'search' });
    expect(parseAppPath('/competition/3')).toEqual({ page: 'competition', id: 3 });
    expect(parseAppPath('/competitions')).toEqual({ page: 'competitions' });
  });

  it('marca caminhos inválidos', () => {
    expect(parseAppPath('/country/brasil').page).toBe('unknown');
    expect(parseAppPath('/region/SP').page).toBe('unknown');
    expect(parseAppPath('/match/abc').page).toBe('unknown');
  });
});

describe('navSection (item aceso no menu)', () => {
  it('cada área acende o seu item', () => {
    expect(navSection('/')).toBe('inicio');
    expect(navSection('/agenda')).toBe('jogos');
    expect(navSection('/live/')).toBe('jogos');
    expect(navSection('/match/12')).toBe('jogos');
    expect(navSection('/competitions')).toBe('tabelas');
    expect(navSection('/competition/1')).toBe('tabelas');
    expect(navSection('/country/BR')).toBe('explorar');
    expect(navSection('/region/BR-RJ')).toBe('explorar');
    expect(navSection('/stadium/1/3d')).toBe('explorar');
    expect(navSection('/minijogos')).toBe('minijogos');
  });

  it('busca, clube e jogador não acendem nada', () => {
    expect(navSection('/search')).toBeNull();
    expect(navSection('/club/1')).toBeNull();
    expect(navSection('/player/9')).toBeNull();
  });
});
