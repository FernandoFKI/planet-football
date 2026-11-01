import { describe, expect, it } from 'vitest';
import { luminance, stadiumSpec } from './stadiumSpec';

describe('stadiumSpec', () => {
  it('porte define anéis e cobertura', () => {
    expect(stadiumSpec('SMALL', false, { primary: null, secondary: null }).tiers).toBe(1);
    const arena = stadiumSpec('ARENA', false, { primary: '#006437', secondary: '#FFFFFF' });
    expect(arena.tiers).toBe(3);
    expect(arena.roof).toBe(true);
    expect(arena.seat).toBe('#006437');
  });

  it('cadeiras brancas viram a cor secundária para aparecer no fundo claro', () => {
    const sp = stadiumSpec('ARENA', false, { primary: '#FFFFFF', secondary: '#D4001C' });
    expect(sp.seat).toBe('#D4001C');
    expect(sp.accent).toBe('#FFFFFF');
    const vasco = stadiumSpec('MEDIUM', false, { primary: '#000000', secondary: '#FFFFFF' });
    expect(vasco.seat).toBe('#000000');
  });

  it('luminância', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#FFFFFF')).toBeCloseTo(1);
  });
});
