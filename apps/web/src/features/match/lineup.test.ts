import { describe, expect, it } from 'vitest';
import { gridPosition, shortName } from './LineupPitch';

describe('escalação', () => {
  it('goleiro embaixo, ataque em cima, colunas distribuídas', () => {
    expect(gridPosition('1:1', 5, 1)).toEqual({ top: 90, left: 50 });
    expect(gridPosition('5:1', 5, 1)!.top).toBe(14);
    expect(gridPosition('2:1', 5, 4)!.left).toBe(12.5);
    expect(gridPosition(null, 5, 1)).toBeNull();
  });

  it('nomes curtos', () => {
    expect(shortName('Guilherme Estrella')).toBe('Estrella');
    expect(shortName('P. Vegetti')).toBe('P. Vegetti');
    expect(shortName('David')).toBe('David');
  });
});
