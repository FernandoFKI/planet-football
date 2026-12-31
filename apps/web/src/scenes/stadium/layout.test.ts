import { describe, expect, it } from 'vitest';
import {
  cutPath,
  pathLengths,
  roundedRectPath,
  seatSlots,
  stackTiers,
  stadiumLayout,
  superellipsePath,
  tierProfile,
} from './layout';
import { PITCH, stadiumSpec, tier, type StadiumSpecInput } from './stadiumSpec';

const input = (over: Partial<StadiumSpecInput> = {}): StadiumSpecInput => ({
  name: 'Estádio Municipal',
  capacity: 30_000,
  stadiumType: 'MEDIUM',
  hasRoof: false,
  countryCode: 'BR',
  colors: { primary: '#1D4E89', secondary: '#F2C230' },
  ...over,
});

describe('contornos', () => {
  it('retângulo arredondado dentro das medidas, com normais unitárias para fora', () => {
    const p = roundedRectPath(6, 4, 1.2);
    expect(p.closed).toBe(true);
    for (let i = 0; i < p.pts.length; i++) {
      const [x, z] = p.pts[i];
      const [nx, nz] = p.nrm[i];
      expect(Math.abs(x)).toBeLessThanOrEqual(6.0001);
      expect(Math.abs(z)).toBeLessThanOrEqual(4.0001);
      expect(Math.hypot(nx, nz)).toBeCloseTo(1);
      // para fora: a normal aponta para longe do centro
      expect(x * nx + z * nz).toBeGreaterThan(0);
    }
  });

  it('pista oficial: 400 m na raia 1 (30 cm da borda interna)', () => {
    const layout = stadiumLayout(stadiumSpec(input({ style: 'athletics' })));
    const t = layout.track!;
    const inner = roundedRectPath(t.straight / 2 + t.radius, t.radius, t.radius);
    const lens = pathLengths(inner, 0.03);
    expect(Math.abs(lens[lens.length - 1] * 10 - 400)).toBeLessThan(0.5);
  });

  it('o oval cresce até o canto do campo caber dentro dele', () => {
    const layout = stadiumLayout(stadiumSpec(input({ capacity: 50_000, stadiumType: 'LARGE' })));
    const { a, b } = layout.inner;
    const n = 2.4;
    const corner = (PITCH.length / 2 / a) ** n + (PITCH.width / 2 / b) ** n;
    expect(corner).toBeLessThan(1);
    expect(superellipsePath(a, b, n, 64).pts.length).toBe(64);
  });

  it('ferradura: abre atrás de um gol', () => {
    const p = cutPath(roundedRectPath(6, 4, 2), ([x]) => x > -3);
    expect(p.closed).toBe(false);
    expect(p.pts.every(([x]) => x > -3)).toBe(true);
    // contínuo: nenhum salto grande entre pontos seguidos
    for (let i = 1; i < p.pts.length; i++) {
      const d = Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]);
      expect(d).toBeLessThan(1);
    }
  });
});

describe('anéis', () => {
  it('o anel de cima fica acima do de baixo, recuado sobre ele', () => {
    const [low, up] = stackTiers([tier(12), tier(10, 0.085)]);
    expect(up.d0).toBeLessThan(low.dEnd);
    expect(up.d0).toBeGreaterThan(low.d0);
    // a parte de baixo do anel superior passa por cima do último degrau do inferior
    expect(up.h0 - up.fascia).toBeGreaterThan(low.hTop + 0.1);
  });

  it('perfil fechado com um degrau de cadeira por fileira', () => {
    const [t] = stackTiers([tier(8)]);
    const edges = tierProfile(t);
    expect(edges.filter((e) => e.kind === 'tread')).toHaveLength(8);
    expect(edges[0].a).toEqual(edges[edges.length - 1].b);
  });
});

describe('planta por família', () => {
  it('inglês: 4 tribunas separadas, perto do campo, com vão nos cantos', () => {
    const layout = stadiumLayout(stadiumSpec(input({ countryCode: 'GB' })));
    expect(layout.sections.map((s) => s.side)).toEqual(['main', 'opposite', 'left', 'right']);
    expect(layout.inner.b - PITCH.width / 2).toBeLessThan(0.6);
    expect(layout.sections.every((s) => s.roof?.kind === 'cantilever')).toBe(true);
  });

  it('arena: anel de refletores na cobertura e telões atrás dos gols', () => {
    const layout = stadiumLayout(stadiumSpec(input({ hasRoof: true })));
    expect(layout.strips).toHaveLength(1);
    expect(layout.screens).toHaveLength(2);
    expect(layout.masts).toHaveLength(0);
    expect(layout.facades).toHaveLength(1);
  });

  it('clássico sem cobertura: 4 torres e pilares na fachada', () => {
    const layout = stadiumLayout(stadiumSpec(input({ capacity: 50_000, stadiumType: 'LARGE' })));
    expect(layout.masts).toHaveLength(4);
    expect(layout.pillars.length).toBeGreaterThan(40);
    expect(layout.masts[0].height).toBeGreaterThan(layout.top);
  });

  it('interior: postes baixos e tribuna principal coberta', () => {
    const layout = stadiumLayout(stadiumSpec(input({ capacity: 8_000, stadiumType: 'SMALL' })));
    const main = layout.sections.find((s) => s.side === 'main')!;
    expect(main.roof).not.toBeNull();
    expect(layout.masts.length).toBe(6);
    expect(layout.masts.every((m) => !m.lattice)).toBe(true);
  });

  it('entorno: esplanada maior que o estádio, árvores fora das ruas', () => {
    const layout = stadiumLayout(stadiumSpec(input()));
    const s = layout.surroundings;
    expect(s.plaza.a).toBeGreaterThan(layout.extent.x);
    expect(s.trees.length).toBeGreaterThan(30);
    for (const t of s.trees) {
      expect(Math.abs(t.x) > s.plaza.a || Math.abs(t.z) > s.plaza.b).toBe(true);
    }
  });
});

describe('cadeiras', () => {
  it('mais capacidade, mais cadeiras; espaçamento maior no celular', () => {
    const small = seatSlots(
      stadiumLayout(stadiumSpec(input({ capacity: 9_000, stadiumType: 'SMALL' }))),
    );
    const big = seatSlots(
      stadiumLayout(stadiumSpec(input({ capacity: 70_000, stadiumType: 'ARENA' }))),
    );
    expect(big.count).toBeGreaterThan(small.count * 2);
    const layout = stadiumLayout(stadiumSpec(input()));
    expect(seatSlots(layout, 0.11).count).toBeLessThan(seatSlots(layout, 0.075).count * 0.75);
  });

  it('nenhuma cadeira dentro do campo', () => {
    const { data, count } = seatSlots(stadiumLayout(stadiumSpec(input({ countryCode: 'GB' }))));
    for (let i = 0; i < count; i++) {
      const x = data[i * 5];
      const z = data[i * 5 + 2];
      expect(Math.abs(x) > PITCH.length / 2 || Math.abs(z) > PITCH.width / 2).toBe(true);
    }
  });
});

describe('pontos de referência', () => {
  it('num lado reto, escolhe o meio (telão atrás do gol, câmera no meio da tribuna)', async () => {
    const { nearestNormal } = await import('./layout');
    const p = roundedRectPath(6, 4, 1);
    const i = nearestNormal(p, [0, 1]);
    expect(p.pts[i][1]).toBeCloseTo(4);
    expect(Math.abs(p.pts[i][0])).toBeLessThan(0.5);
    const e = nearestNormal(p, [-1, 0]);
    expect(Math.abs(p.pts[e][1])).toBeLessThan(0.5);
  });
});
