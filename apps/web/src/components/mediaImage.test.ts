import { describe, expect, it } from 'vitest';
import { imageSources } from './MediaImage';

describe('endereços do escudo', () => {
  it('tenta o cache da API duas vezes e depois a CDN do provedor direto', () => {
    expect(imageSources('/api/media/teams/133.png')).toEqual([
      '/api/media/teams/133.png',
      '/api/media/teams/133.png?tentativa=2',
      'https://media.api-sports.io/football/teams/133.png',
    ]);
  });
  it('outras URLs ficam como estão; sem URL, nada', () => {
    expect(imageSources('https://exemplo.com/a.png')).toEqual(['https://exemplo.com/a.png']);
    expect(imageSources(null)).toEqual([]);
  });
});
