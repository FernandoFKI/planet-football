import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });

const { saveResult } = await import('./records');

describe('recordes dos minijogos (localStorage não é confiável)', () => {
  beforeEach(() => store.clear());

  it('valor adulterado vira zero e o recorde novo é gravado como número', () => {
    store.set(
      'pf:minijogos',
      JSON.stringify({ placar: { best: '<b>999</b>', plays: -4 }, outro: { best: 1 } }),
    );
    expect(saveResult('placar', 7)).toBe(true);
    const saved = JSON.parse(store.get('pf:minijogos')!);
    expect(saved).toEqual({ placar: { best: 7, plays: 1 } });
  });

  it('JSON inválido ou lista no lugar do objeto: começa do zero', () => {
    store.set('pf:minijogos', '[1,2,3]');
    expect(saveResult('estadio', 3)).toBe(true);
    store.set('pf:minijogos', '{quebrado');
    expect(saveResult('sorteio', 2, true)).toBe(true);
    expect(JSON.parse(store.get('pf:minijogos')!)).toEqual({
      sorteio: { best: 2, plays: 1, titles: 1 },
    });
  });
});
