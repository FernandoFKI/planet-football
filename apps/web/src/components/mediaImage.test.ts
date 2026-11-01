import { describe, expect, it } from 'vitest';
import { imageSources, variantSize } from './MediaImage';

describe('endereços do escudo', () => {
  it('pede a versão pequena com srcset 1x/2x, tenta de novo e depois a CDN do provedor', () => {
    expect(imageSources('/api/media/teams/133.png', 22, 1)).toEqual([
      {
        src: '/api/media/teams/133.png?s=32',
        srcSet: '/api/media/teams/133.png?s=32 1x, /api/media/teams/133.png?s=64 2x',
      },
      {
        src: '/api/media/teams/133.png?s=32&tentativa=2',
        srcSet:
          '/api/media/teams/133.png?s=32&tentativa=2 1x, /api/media/teams/133.png?s=64&tentativa=2 2x',
        retry: true,
      },
      { src: 'https://media.api-sports.io/football/teams/133.png' },
    ]);
  });
  it('em tela 2x, o src é o mesmo arquivo que o srcset escolhe', () => {
    expect(imageSources('/api/media/teams/133.png', 54, 2)[0].src).toBe(
      '/api/media/teams/133.png?s=128',
    );
  });
  it('outras URLs ficam como estão; sem URL, nada', () => {
    expect(imageSources('https://exemplo.com/a.png', 28)).toEqual([
      { src: 'https://exemplo.com/a.png' },
    ]);
    expect(imageSources(null, 28)).toEqual([]);
  });
  it('arredonda para 32/64/128, sem passar de 128', () => {
    expect([10, 32, 33, 64, 65, 120, 300].map(variantSize)).toEqual([
      32, 32, 64, 64, 128, 128, 128,
    ]);
  });
});
