import { describe, expect, it } from 'vitest';
import { liteByDefault, readLitePreference, tierFor } from './device';

describe('perfil do aparelho', () => {
  const desktop = { mobile: false, cores: 8, memory: 8, reducedMotion: false };

  it('celular, poucos núcleos ou pouca memória = qualidade baixa', () => {
    expect(tierFor(desktop)).toBe('high');
    expect(tierFor({ ...desktop, mobile: true })).toBe('low');
    expect(tierFor({ ...desktop, cores: 4 })).toBe('low');
    expect(tierFor({ ...desktop, memory: 4 })).toBe('low');
    expect(tierFor({ ...desktop, memory: null })).toBe('high');
  });

  it('modo leve pela URL tem prioridade', () => {
    expect(readLitePreference('?lite=1')).toBe(true);
    expect(readLitePreference('?lite=0')).toBe(false);
    expect(readLitePreference('')).toBe(false); // sem localStorage no teste
  });
});

describe('liteByDefault: o celular abre leve', () => {
  const phone = { phone: true, webgl: true };
  const pc = { phone: false, webgl: true };

  it('sem WebGL é sempre leve, nem a URL muda isso', () => {
    expect(liteByDefault({ phone: false, webgl: false }, null, '')).toBe(true);
    expect(liteByDefault({ phone: false, webgl: false }, false, '?lite=0')).toBe(true);
  });

  it('?lite=1 e ?lite=0 mandam, por cima da escolha salva e do aparelho', () => {
    expect(liteByDefault(pc, false, '?lite=1')).toBe(true);
    expect(liteByDefault(phone, true, '?lite=0')).toBe(false);
    expect(liteByDefault(phone, null, '?x=1&lite=0')).toBe(false);
  });

  it('valor estranho na URL é ignorado', () => {
    expect(liteByDefault(pc, null, '?lite=talvez')).toBe(false);
    expect(liteByDefault(phone, null, '?lite=')).toBe(true);
  });

  it('a escolha salva vale quando a URL não diz nada', () => {
    expect(liteByDefault(phone, false, '')).toBe(false); // pediu o 3D no celular
    expect(liteByDefault(pc, true, '')).toBe(true); // pediu o leve no computador
  });

  it('sem escolha: celular leve, computador no globo', () => {
    expect(liteByDefault(phone, null, '')).toBe(true);
    expect(liteByDefault(pc, null, '')).toBe(false);
  });
});
