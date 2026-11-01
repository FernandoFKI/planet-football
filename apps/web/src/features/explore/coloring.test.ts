import { describe, expect, it } from 'vitest';
import { colorGraph } from './coloring';

describe('colorGraph', () => {
  it('vizinhos sempre com cores diferentes', () => {
    // roda com 5 regiões em volta de um centro
    const n = [
      [1, 2, 3, 4, 5],
      [0, 2, 5],
      [0, 1, 3],
      [0, 2, 4],
      [0, 3, 5],
      [0, 4, 1],
    ];
    const c = colorGraph(n, 6);
    n.forEach((list, i) => list.forEach((j) => expect(c[i]).not.toBe(c[j])));
    expect(Math.max(...c)).toBeLessThan(6);
  });
});
