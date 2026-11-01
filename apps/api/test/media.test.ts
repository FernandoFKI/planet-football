import { describe, expect, it } from 'vitest';
import { localMediaUrl, playerPhotoUrl, sniffImage } from '../src/services/media.service';

describe('cache de mídia', () => {
  it('reescreve URLs da CDN do provedor (inclusive os hosts numerados)', () => {
    expect(localMediaUrl('https://media.api-sports.io/football/teams/133.png')).toBe(
      '/api/media/teams/133.png',
    );
    expect(localMediaUrl('https://media-2.api-sports.io/football/leagues/71.png')).toBe(
      '/api/media/leagues/71.png',
    );
    expect(localMediaUrl('https://outro.site/x.png')).toBe('https://outro.site/x.png');
  });

  it('reconhece imagem pelo conteúdo e recusa página de erro', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(sniffImage(png)).toBe('png');
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('svg');
    expect(sniffImage(Buffer.from('<!doctype html><title>403</title>'))).toBeNull();
  });

  it('foto do jogador pelo ID do provedor', () => {
    expect(playerPhotoUrl('api-football', '1100', null)).toBe('/api/media/players/1100.png');
    expect(playerPhotoUrl('outro', '1100', null)).toBeNull();
  });
});
