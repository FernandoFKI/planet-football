import { describe, expect, it } from 'vitest';
import { stadiumLayout } from './layout';
import {
  chooseArchetype,
  luminance,
  PITCH,
  shadeHex,
  stadiumCaption,
  stadiumSpec,
  type StadiumSpecInput,
} from './stadiumSpec';

const base = (over: Partial<StadiumSpecInput> = {}): StadiumSpecInput => ({
  name: 'Estádio Municipal',
  capacity: 30_000,
  stadiumType: 'MEDIUM',
  hasRoof: false,
  countryCode: 'BR',
  colors: { primary: '#1D4E89', secondary: '#F2C230' },
  ...over,
});

describe('stadiumSpec: família do estádio', () => {
  it('escolhe pelo país, porte e cobertura', () => {
    expect(chooseArchetype(base({ capacity: 9_000, stadiumType: 'SMALL' }), null)).toBe('small');
    expect(chooseArchetype(base({ hasRoof: true }), null)).toBe('arena');
    expect(chooseArchetype(base({ capacity: 70_000, stadiumType: 'ARENA' }), null)).toBe('arena');
    expect(chooseArchetype(base({ capacity: 50_000, stadiumType: 'LARGE' }), null)).toBe('classic');
    expect(chooseArchetype(base({ countryCode: 'GB' }), null)).toBe('english');
    // inglês grande e coberto é arena (Emirates, Tottenham)
    expect(
      chooseArchetype(base({ countryCode: 'GB', capacity: 60_000, hasRoof: true }), null),
    ).toBe('arena');
  });

  it('capacidade desconhecida usa o porte', () => {
    expect(stadiumSpec(base({ capacity: null, stadiumType: 'SMALL' })).archetype).toBe('small');
    expect(stadiumSpec(base({ capacity: null, stadiumType: 'ARENA' })).archetype).toBe('arena');
  });

  it('respeita o estilo explícito, mas o preset vem antes', () => {
    expect(stadiumSpec(base({ style: 'athletics' })).archetype).toBe('athletics');
    expect(stadiumSpec(base({ style: 'athletics' })).plan).toBe('track');
    expect(stadiumSpec(base({ name: 'Allianz Parque', style: 'small' })).archetype).toBe('arena');
  });

  it('tribunas separadas só no inglês e no interior; bacia contínua nos outros', () => {
    expect(stadiumSpec(base({ countryCode: 'GB' })).stands).not.toBeNull();
    expect(
      stadiumSpec(base({ capacity: 8_000, stadiumType: 'SMALL' })).stands?.main?.roof,
    ).not.toBe('none');
    const arena = stadiumSpec(base({ hasRoof: true }));
    expect(arena.stands).toBeNull();
    expect(arena.roof).toBe('ring');
    expect(arena.lights).toBe('ring');
    expect(arena.tiers.length).toBeGreaterThanOrEqual(2);
  });

  it('estádio clássico sem cobertura tem torres; o inglês tem telhado por tribuna', () => {
    const classic = stadiumSpec(base({ capacity: 50_000, stadiumType: 'LARGE' }));
    expect(classic.roof).toBe('none');
    expect(classic.lights).toBe('towers');
    expect(classic.plan).toBe('oval');
    const english = stadiumSpec(base({ countryCode: 'GB' }));
    expect(english.roof).toBe('stands');
    expect(english.facade).toBe('brick');
  });

  it('é determinístico: o mesmo estádio sai sempre igual', () => {
    expect(stadiumSpec(base())).toEqual(stadiumSpec(base()));
    expect(stadiumSpec(base()).seed).not.toBe(stadiumSpec(base({ name: 'Outro' })).seed);
  });
});

describe('stadiumSpec: cores do clube', () => {
  it('cadeiras e fachada nas cores do clube', () => {
    const sp = stadiumSpec(base({ colors: { primary: '#006437', secondary: '#FFFFFF' } }));
    expect(sp.colors.seat).toBe('#006437');
    expect(sp.colors.accent).toBe('#FFFFFF');
    expect(sp.colors.facade).toBe('#006437');
  });

  it('cadeiras brancas viram a cor secundária para aparecer no fundo claro', () => {
    const sp = stadiumSpec(base({ colors: { primary: '#FFFFFF', secondary: '#D4001C' } }));
    expect(sp.colors.seat).toBe('#D4001C');
    expect(sp.colors.accent).toBe('#FFFFFF');
    const vasco = stadiumSpec(base({ colors: { primary: '#000000', secondary: '#FFFFFF' } }));
    expect(vasco.colors.seat).toBe('#000000');
  });

  it('sem cor de clube usa uma cor neutra', () => {
    const sp = stadiumSpec(base({ colors: { primary: null, secondary: null } }));
    expect(sp.colors.seat).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('luminância e tons', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#FFFFFF')).toBeCloseTo(1);
    expect(shadeHex('#FFFFFF', 0.5)).toBe('#808080');
    expect(shadeHex('#000000', -0.5)).toBe('#808080');
  });
});

describe('família inglesa pela capacidade', () => {
  const english = (capacity: number) =>
    stadiumSpec({
      name: `Estádio de teste ${capacity}`,
      capacity,
      stadiumType: 'LARGE',
      hasRoof: false,
      countryCode: 'GB',
      colors: { primary: '#C8102E', secondary: '#FFFFFF' },
    });
  const seats = (s: ReturnType<typeof english>) =>
    Object.values(s.stands!).reduce(
      (n, st) => n + (st?.tiers.reduce((m, t) => m + t.rows, 0) ?? 0),
      0,
    );

  it('mais lugares, mais fileiras e anéis (168 mil não sai igual a 30 mil)', () => {
    const caps = [12_000, 30_000, 50_000, 75_000, 168_000];
    const specs = caps.map(english);
    specs.forEach((s) => expect(s.archetype).toBe('english'));
    const rows = specs.map(seats);
    for (let i = 1; i < rows.length; i++)
      expect(rows[i], String(caps[i])).toBeGreaterThan(rows[i - 1]);
    expect(specs[0].stands!.main!.tiers).toHaveLength(1);
    expect(specs[1].stands!.main!.tiers).toHaveLength(2);
    expect(specs[4].stands!.main!.tiers).toHaveLength(3);
    const tops = specs.map((s) => stadiumLayout(s).top);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1]);
  });

  it('cantos fechados a partir de 40 mil lugares, sem passar da tribuna vizinha mais baixa', () => {
    expect(english(30_000).cornerStands).toBe(false);
    const big = english(60_000);
    expect(big.cornerStands).toBe(true);
    const layout = stadiumLayout(big);
    const corners = layout.sections.filter((s) => s.key.startsWith('corner-'));
    expect(corners).toHaveLength(4);
    const top = (side: string) => layout.sections.find((s) => s.side === side)!.top;
    for (const c of corners) {
      const [, along, end] = c.key.split('-');
      expect(c.top).toBeLessThanOrEqual(Math.min(top(along), top(end)) + 1e-9);
      // o leque fica no quadrante do canto, fora do campo
      for (const [x, z] of c.path.pts) {
        expect(Math.abs(x)).toBeGreaterThan(PITCH.length / 2);
        expect(Math.abs(z)).toBeGreaterThan(PITCH.width / 2);
      }
    }
    expect(stadiumLayout(english(30_000)).sections).toHaveLength(4);
  });
});

describe('rodapé do estádio em tela cheia', () => {
  it('"Modelo do estádio" só com o .glb carregado; sem ele, o texto do ilustrativo', () => {
    expect(stadiumCaption({ modelShown: true, preset: false, archetype: 'arena' })).toBe(
      'Modelo do estádio',
    );
    expect(stadiumCaption({ modelShown: false, preset: true, archetype: 'classic' })).toBe(
      'Forma aproximada do estádio, nas cores do clube',
    );
    expect(stadiumCaption({ modelShown: false, preset: false, archetype: 'english' })).toBe(
      'Modelo ilustrativo de estádio inglês, nas cores do clube',
    );
  });
});
