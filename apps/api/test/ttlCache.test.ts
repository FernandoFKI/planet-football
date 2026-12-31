import { describe, expect, it } from 'vitest';
import { LruTtl, memo, sample } from '../src/services/ttlCache';

describe('caches em memória', () => {
  it('LruTtl: teto de itens (sai o usado há mais tempo) e prazo', () => {
    let now = 0;
    const c = new LruTtl<string, number>(3, 1000, () => now);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.get('a')).toBe(1); // "a" passa a ser o mais recente
    c.set('d', 4);
    expect(c.size).toBe(3);
    expect(c.has('b')).toBe(false);
    expect(c.get('a')).toBe(1);
    now = 1000;
    expect(c.get('a')).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it('LruTtl aguenta uma varredura de 100 mil ids sem crescer', () => {
    const c = new LruTtl<string, true>(5000, 60_000);
    for (let i = 0; i < 100_000; i++) c.set(`players/${i}`, true);
    expect(c.size).toBe(5000);
  });

  it('memo: uma carga para pedidos simultâneos, recarrega ao vencer e não guarda falha', async () => {
    let now = 0;
    let loads = 0;
    let fail = false;
    const get = memo(
      1000,
      async () => {
        loads++;
        if (fail) throw new Error('banco fora');
        return loads;
      },
      () => now,
    );
    expect(await Promise.all([get(), get(), get()])).toEqual([1, 1, 1]);
    expect(await get()).toBe(1);
    now = 1000;
    fail = true;
    await expect(get()).rejects.toThrow('banco fora');
    fail = false;
    expect(await get()).toBe(3);
    expect(loads).toBe(3);
  });

  it('sample: itens diferentes, sem mexer na lista, no máximo o tamanho dela', () => {
    const list = Array.from({ length: 50 }, (_, i) => i);
    const picked = sample(list, 10);
    expect(new Set(picked).size).toBe(10);
    expect(list).toEqual(Array.from({ length: 50 }, (_, i) => i));
    expect(sample([1, 2], 5).sort()).toEqual([1, 2]);
    expect(sample([], 3)).toEqual([]);
  });
});
