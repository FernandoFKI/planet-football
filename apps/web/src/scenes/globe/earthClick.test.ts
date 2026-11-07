import { describe, expect, it } from 'vitest';
import { isPress } from './Earth';

describe('clique no globo', () => {
  it('apertar e soltar no mesmo lugar é clique', () => {
    expect(isPress({ x: 10, y: 10, onCanvas: true }, { x: 13, y: 12 })).toBe(true);
  });

  it('arrastar e soltar em cima de um estado não é clique', () => {
    expect(isPress({ x: 10, y: 10, onCanvas: true }, { x: 16, y: 10 })).toBe(false);
    expect(isPress({ x: 10, y: 10, onCanvas: true }, { x: 300, y: 200 })).toBe(false);
  });

  it('aperto que começou num alfinete (ou fora do canvas) não vira clique no mapa', () => {
    expect(isPress({ x: 10, y: 10, onCanvas: false }, { x: 10, y: 10 })).toBe(false);
    expect(isPress(null, { x: 10, y: 10 })).toBe(false);
  });
});
