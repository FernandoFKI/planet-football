import { describe, expect, it } from 'vitest';
import { ranks } from './Leaders';

describe('posições da artilharia', () => {
  it('empates dividem a posição e a seguinte pula', () => {
    expect(ranks([9, 7, 7, 5, 5, 5, 2])).toEqual([1, 2, 2, 4, 4, 4, 7]);
  });
});
