import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readableColor } from './color';
import { readThemeChoice, resolveTheme, saveThemeChoice, THEME_COLOR, THEME_KEY } from './theme';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('tema', () => {
  it('"sistema" segue o prefers-color-scheme; claro e escuro ignoram', () => {
    expect(resolveTheme('system', true)).toBe(true);
    expect(resolveTheme('system', false)).toBe(false);
    expect(resolveTheme('light', true)).toBe(false);
    expect(resolveTheme('dark', false)).toBe(true);
  });

  it('guarda a escolha e volta ao padrão quando é "sistema"', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    saveThemeChoice('dark');
    expect(readThemeChoice()).toBe('dark');
    saveThemeChoice('system');
    expect(storage.data.has(THEME_KEY)).toBe(false);
    expect(readThemeChoice()).toBe('system');
  });

  it('tolera armazenamento bloqueado ou valor estranho', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
    });
    expect(readThemeChoice()).toBe('system');
    expect(() => saveThemeChoice('dark')).not.toThrow();
    vi.stubGlobal('localStorage', fakeStorage({ [THEME_KEY]: 'roxo' }));
    expect(readThemeChoice()).toBe('system');
  });

  it('o script do index.html decide igual ao React (sem piscar o tema errado)', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
    for (const choice of [null, 'light', 'dark'] as const)
      for (const systemDark of [false, true]) {
        const meta = { content: THEME_COLOR.light };
        const root = { dataset: {} as Record<string, string> };
        vi.stubGlobal('localStorage', fakeStorage(choice ? { [THEME_KEY]: choice } : {}));
        vi.stubGlobal('matchMedia', () => ({ matches: systemDark }));
        vi.stubGlobal('document', { documentElement: root, querySelector: () => meta });
        new Function(script)();
        const dark = resolveTheme(choice ?? 'system', systemDark);
        expect(root.dataset.theme).toBe(dark ? 'dark' : 'light');
        expect(meta.content).toBe(dark ? THEME_COLOR.dark : THEME_COLOR.light);
      }
  });
});

describe('cor do clube legível', () => {
  it('no claro evita branco; no escuro evita preto e azul-marinho', () => {
    expect(readableColor('#FFFFFF', '#C52613', 'x')).toBe('#C52613');
    expect(readableColor('#000000', '#FFFFFF', 'x', true)).toBe('#FFFFFF');
    expect(readableColor('#0B1F3F', null, 'x', true)).toBe('x');
  });
});
