import { describe, expect, it } from 'vitest';
import { globeFrameloop } from './frameloop';

describe('quando o globo desenha', () => {
  const base = { paused: false, spin: true, reducedMotion: false, focused: false };

  it('sem parar só girando sozinho na tela inicial', () => {
    expect(globeFrameloop(base)).toBe('always');
  });

  it('sob demanda com o giro pausado, com movimento reduzido ou com algo em foco', () => {
    expect(globeFrameloop({ ...base, spin: false })).toBe('demand');
    expect(globeFrameloop({ ...base, reducedMotion: true })).toBe('demand');
    expect(globeFrameloop({ ...base, focused: true })).toBe('demand');
  });

  it('nunca com o estádio em tela cheia por cima', () => {
    expect(globeFrameloop({ ...base, paused: true })).toBe('never');
  });
});
