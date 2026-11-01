import { describe, expect, it } from 'vitest';
import { readLitePreference, tierFor } from './device';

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
