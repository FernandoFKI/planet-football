import { seeded } from './random';
import { PITCH, type StadiumSpec, type StandSide, type TierSpec } from './stadiumSpec';

/**
 * Planta do estádio a partir do spec: contornos, anéis, coberturas, refletores,
 * telões e entorno. Só números (sem three.js), para poder testar.
 * Unidade 1 = 10 m; x ao longo do campo, z na largura; tribuna principal em z < 0.
 */

export type V2 = [number, number];
export type V3 = [number, number, number];

/** Linha de frente de uma arquibancada: pontos e normais para fora (longe do campo). */
export interface Path {
  pts: V2[];
  nrm: V2[];
  closed: boolean;
}

export interface TierGeom {
  /** Distância da linha de frente até o primeiro degrau. */
  d0: number;
  /** Altura do primeiro degrau. */
  h0: number;
  rows: number;
  step: number;
  rise: number;
  /** Altura da mureta/faixa na frente do anel (abaixo de h0). */
  fascia: number;
  /** Fim do último degrau. */
  dEnd: number;
  /** Altura do último degrau. */
  hTop: number;
}

export interface RoofGeom {
  kind: 'ring' | 'cantilever' | 'gable';
  path: Path;
  /** Borda de trás (sobre o fundo da arquibancada) e borda da frente (sobre o campo). */
  dOut: number;
  dIn: number;
  hOut: number;
  hIn: number;
}

export interface Section {
  key: string;
  /** Lado da tribuna separada; null = bacia contínua. */
  side: StandSide | null;
  path: Path;
  tiers: TierGeom[];
  /** Fundo do anel mais externo. */
  dBack: number;
  /** Altura do topo (último degrau + parapeito). */
  top: number;
  roof: RoofGeom | null;
}

export interface LightHead {
  pos: V3;
  /** Ponto para onde o refletor aponta. */
  aim: V3;
  /** Largura do painel de lâmpadas. */
  size: number;
}

export interface Mast {
  base: V3;
  height: number;
  /** Torre treliçada (true) ou poste simples. */
  lattice: boolean;
}

export interface ScreenGeom {
  pos: V3;
  /** Rotação em y para olhar o centro do campo. */
  rotY: number;
  w: number;
  h: number;
  /** Altura dos pés (0 = pendurado na cobertura). */
  legs: number;
}

export interface Surroundings {
  plaza: { a: number; b: number; r: number };
  streets: { x: number; z: number; length: number; width: number; along: 'x' | 'z' }[];
  parking: { x: number; z: number; w: number; d: number } | null;
  cars: { x: number; z: number; rot: number; color: number }[];
  trees: { x: number; z: number; s: number; kind: number }[];
}

export interface StadiumLayout {
  sections: Section[];
  /** Meias-medidas do contorno interno da bacia (ou da linha das tribunas). */
  inner: { a: number; b: number };
  /** Meias-medidas externas (fachada e cobertura incluídas). */
  extent: { x: number; z: number };
  outerW: number;
  outerH: number;
  /** Topo das arquibancadas mais altas. */
  top: number;
  /** Topo da cobertura (ou das arquibancadas). */
  roofTop: number;
  /** Maior profundidade de arquibancada. */
  total: number;
  /** Fachada contínua (bacia) ou uma por tribuna. */
  facades: { path: Path; d: number; height: number }[];
  /** Pilares da fachada clássica: posição e altura. */
  pillars: { x: number; z: number; rot: number; h: number }[];
  masts: Mast[];
  heads: LightHead[];
  /** Faixas de luz (anel na cobertura ou frente do telhado). */
  strips: { path: Path; d: number; h: number }[];
  /** Até 4 luzes de verdade (spotLight) para a noite. */
  spots: V3[];
  screens: ScreenGeom[];
  /** Olho da vista "arquibancada": no alto da tribuna oposta. */
  standsEye: V3;
  /** Pista de atletismo (raio interno da curva e meia-reta). */
  track: { straight: number; radius: number; lanes: number; lane: number } | null;
  surroundings: Surroundings;
}

// --- Contornos ---------------------------------------------------------------

/** Retângulo de cantos arredondados (raio r ≥ b vira o contorno de pista). */
export function roundedRectPath(a: number, b: number, r: number, maxSeg = 0.45, arcSeg = 10) {
  const rr = Math.min(r, a, b);
  const cx = a - rr;
  const cz = b - rr;
  const pts: V2[] = [];
  const nrm: V2[] = [];
  const line = (x0: number, z0: number, x1: number, z1: number, n: V2) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-6) return;
    const k = Math.max(1, Math.ceil(len / maxSeg));
    for (let i = 0; i < k; i++) {
      pts.push([x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k]);
      nrm.push(n);
    }
  };
  const arc = (ox: number, oz: number, a0: number) => {
    if (rr < 1e-6) return;
    for (let i = 0; i < arcSeg; i++) {
      const t = a0 + ((Math.PI / 2) * i) / arcSeg;
      pts.push([ox + rr * Math.cos(t), oz + rr * Math.sin(t)]);
      nrm.push([Math.cos(t), Math.sin(t)]);
    }
  };
  line(-cx, -b, cx, -b, [0, -1]);
  arc(cx, -cz, -Math.PI / 2);
  line(a, -cz, a, cz, [1, 0]);
  arc(cx, cz, 0);
  line(cx, b, -cx, b, [0, 1]);
  arc(-cx, cz, Math.PI / 2);
  line(-a, cz, -a, -cz, [-1, 0]);
  arc(-cx, -cz, Math.PI);
  return { pts, nrm, closed: true } satisfies Path;
}

/** Superelipse |x/a|^n + |z/b|^n = 1 (n ≈ 2,4: oval de estádio antigo). */
export function superellipsePath(a: number, b: number, n: number, count = 128): Path {
  const pts: V2[] = [];
  const nrm: V2[] = [];
  const e = 2 / n;
  for (let i = 0; i < count; i++) {
    // começa no meio do lado principal (z negativo), como o retângulo
    const t = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = a * Math.sign(c) * Math.abs(c) ** e;
    const z = b * Math.sign(s) * Math.abs(s) ** e;
    const gx = (Math.sign(x) * Math.abs(x / a) ** (n - 1)) / a;
    const gz = (Math.sign(z) * Math.abs(z / b) ** (n - 1)) / b;
    const len = Math.hypot(gx, gz) || 1;
    pts.push([x, z]);
    nrm.push([gx / len, gz / len]);
  }
  return { pts, nrm, closed: true };
}

export function offsetPoint(path: Path, i: number, d: number): V2 {
  const [x, z] = path.pts[i];
  const [nx, nz] = path.nrm[i];
  return [x + nx * d, z + nz * d];
}

/** Tira um trecho do contorno (ferradura ou cobertura só da principal). */
export function cutPath(path: Path, keep: (p: V2) => boolean): Path {
  const n = path.pts.length;
  const ok = path.pts.map(keep);
  if (ok.every(Boolean)) return path;
  // começa logo depois do buraco, para o trecho ficar contínuo
  let start = ok.findIndex((v, i) => v && !ok[(i - 1 + n) % n]);
  if (start < 0) start = 0;
  const pts: V2[] = [];
  const nrm: V2[] = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!ok[i]) break;
    pts.push(path.pts[i]);
    nrm.push(path.nrm[i]);
  }
  return { pts, nrm, closed: false };
}

function straightPath(x0: number, z0: number, x1: number, z1: number, n: V2): Path {
  return {
    pts: [
      [x0, z0],
      [x1, z1],
    ],
    nrm: [n, n],
    closed: false,
  };
}

/** Comprimento acumulado do contorno deslocado d para fora. */
export function pathLengths(path: Path, d = 0) {
  const out = [0];
  const n = path.pts.length;
  const last = path.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const [x0, z0] = offsetPoint(path, i, d);
    const [x1, z1] = offsetPoint(path, (i + 1) % n, d);
    out.push(out[i] + Math.hypot(x1 - x0, z1 - z0));
  }
  return out;
}

/**
 * Pontos espaçados ao longo do contorno deslocado d. `gapEvery` deixa um vão
 * (escada) a cada tantos pontos. Devolve x, z e a normal para fora.
 */
export function sampleAlong(path: Path, d: number, spacing: number, gapEvery = 0) {
  const lens = pathLengths(path, d);
  const total = lens[lens.length - 1];
  const n = path.pts.length;
  const out: { x: number; z: number; nx: number; nz: number }[] = [];
  const count = Math.floor(total / spacing);
  const margin = path.closed ? 0 : spacing * 0.6;
  let seg = 0;
  for (let k = 0; k < count; k++) {
    if (gapEvery && k % gapEvery === gapEvery - 1) continue;
    const at = margin + (k + 0.5) * ((total - 2 * margin) / count);
    while (seg < lens.length - 2 && lens[seg + 1] < at) seg++;
    const span = lens[seg + 1] - lens[seg] || 1;
    const f = Math.min(1, Math.max(0, (at - lens[seg]) / span));
    const [x0, z0] = offsetPoint(path, seg, d);
    const [x1, z1] = offsetPoint(path, (seg + 1) % n, d);
    const [ax, az] = path.nrm[seg];
    const [bx, bz] = path.nrm[(seg + 1) % n];
    const nx = ax + (bx - ax) * f;
    const nz = az + (bz - az) * f;
    const nl = Math.hypot(nx, nz) || 1;
    out.push({ x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, nx: nx / nl, nz: nz / nl });
  }
  return out;
}

// --- Anéis ---------------------------------------------------------------------

const PARAPET = 0.1;

/** Empilha os anéis: o de cima recua um pouco sobre o de baixo, com camarotes no meio. */
export function stackTiers(tiers: TierSpec[], firstHeight = 0.12): TierGeom[] {
  const out: TierGeom[] = [];
  let d0 = 0;
  let h0 = firstHeight;
  tiers.forEach((t, i) => {
    const fascia = i === 0 ? h0 : 0.22;
    const g: TierGeom = {
      d0,
      h0,
      rows: t.rows,
      step: t.step,
      rise: t.rise,
      fascia,
      dEnd: d0 + t.rows * t.step,
      hTop: h0 + (t.rows - 1) * t.rise,
    };
    out.push(g);
    // o próximo anel começa recuado ~20% sobre este, acima de um andar de camarotes
    const depth = g.dEnd - g.d0;
    d0 = g.dEnd - depth * 0.2;
    h0 = g.hTop + 0.45;
  });
  return out;
}

/**
 * Contorno do anel em (d, h), fechado, com o tipo de cada lado: degrau
 * (cadeira), espelho do degrau, faixa da frente, fundo e parte de baixo.
 */
export type EdgeKind = 'tread' | 'riser' | 'fascia' | 'back' | 'under';
export function tierProfile(t: TierGeom) {
  const edges: { a: V2; b: V2; kind: EdgeKind }[] = [];
  const bottom = t.h0 - t.fascia;
  let p: V2 = [t.d0, bottom];
  const to = (q: V2, kind: EdgeKind) => {
    edges.push({ a: p, b: q, kind });
    p = q;
  };
  to([t.d0, t.h0], 'fascia');
  for (let r = 0; r < t.rows; r++) {
    const h = t.h0 + r * t.rise;
    if (r > 0) to([t.d0 + r * t.step, h], 'riser');
    to([t.d0 + (r + 1) * t.step, h], 'tread');
  }
  to([t.dEnd, t.hTop + PARAPET], 'back');
  to([t.dEnd, bottom], 'back');
  to([t.d0, bottom], 'under');
  return edges;
}

function sectionFrom(key: string, side: StandSide | null, path: Path, tiers: TierSpec[]): Section {
  const geoms = stackTiers(tiers);
  const dBack = Math.max(...geoms.map((g) => g.dEnd));
  const top = Math.max(...geoms.map((g) => g.hTop)) + PARAPET;
  return { key, side, path, tiers: geoms, dBack, top, roof: null };
}

function roofFor(
  kind: RoofGeom['kind'],
  path: Path,
  sec: Section,
  cover: number,
  sectionTop = sec.top,
): RoofGeom {
  const dOut = sec.dBack + 0.06;
  if (kind === 'gable') {
    return { kind, path, dOut, dIn: -0.08, hOut: sectionTop + 0.32, hIn: sectionTop + 0.32 };
  }
  const dIn = cover >= 1 ? -0.05 : sec.dBack * (1 - cover);
  return { kind, path, dOut, dIn, hOut: sectionTop + 0.38, hIn: sectionTop + 0.38 + 0.14 };
}

/**
 * Ponto do contorno cuja normal mais se parece com a direção pedida; num lado
 * reto (normais iguais), o mais perto do eixo dessa direção.
 */
export function nearestNormal(path: Path, dir: V2) {
  let best = 0;
  let bestScore = -Infinity;
  path.nrm.forEach(([x, z], i) => {
    const [px, pz] = path.pts[i];
    const score = (x * dir[0] + z * dir[1]) * 1000 - Math.abs(-px * dir[1] + pz * dir[0]);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

const toCenter = (x: number, z: number) => Math.atan2(-x, -z);

/**
 * Arquibancadas de canto entre duas tribunas retas: um leque em volta do canto,
 * com os anéis da tribuna vizinha mais baixa. Sem elas, o vão do canto mostra
 * o fundo das cadeiras (estádio inglês grande sempre tem o canto fechado).
 */
function cornerSections(spec: StadiumSpec, a: number, b: number, sideLen: number, endLen: number) {
  const stands = spec.stands!;
  const out: Section[] = [];
  const corners: [number, number, StandSide, StandSide][] = [
    [-1, -1, 'main', 'left'],
    [1, -1, 'main', 'right'],
    [1, 1, 'opposite', 'right'],
    [-1, 1, 'opposite', 'left'],
  ];
  for (const [sx, sz, along, end] of corners) {
    const s1 = stands[along];
    const s2 = stands[end];
    if (!s1?.tiers.length || !s2?.tiers.length) continue;
    // o canto repete os anéis da vizinha mais baixa: fecha o vão sem passar dela
    const height = (tiers: TierSpec[]) => Math.max(...stackTiers(tiers).map((g) => g.hTop));
    const tiers = height(s1.tiers) <= height(s2.tiers) ? s1.tiers : s2.tiers;
    const cx = sx * sideLen;
    const cz = sz * endLen;
    const r = (b - endLen + (a - sideLen)) / 2;
    // do lado da tribuna lateral (normal em z) até o do fundo (normal em x)
    const from = Math.atan2(sz, 0);
    const to = Math.atan2(0, sx);
    let delta = to - from;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    const pts: V2[] = [];
    const nrm: V2[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = from + (delta * i) / steps;
      const n: V2 = [Math.cos(t), Math.sin(t)];
      pts.push([cx + n[0] * r, cz + n[1] * r]);
      nrm.push(n);
    }
    // mesmo sentido das tribunas retas (normal à direita de quem anda), para as faces
    // ficarem viradas para fora
    const [p0, p1] = [pts[0], pts[steps]];
    const mid = nrm[steps / 2];
    if ((p1[0] - p0[0]) * mid[1] - (p1[1] - p0[1]) * mid[0] > 0) {
      pts.reverse();
      nrm.reverse();
    }
    const sec = sectionFrom(`corner-${along}-${end}`, null, { pts, nrm, closed: false }, tiers);
    if (s1.roof !== 'none' && s2.roof !== 'none')
      sec.roof = roofFor('cantilever', sec.path, sec, spec.roofCover);
    out.push(sec);
  }
  return out;
}

// --- Montagem ------------------------------------------------------------------

export function stadiumLayout(spec: StadiumSpec): StadiumLayout {
  const rand = seeded(spec.seed);
  const sections: Section[] = [];
  let inner = { a: PITCH.length / 2 + spec.clearEnd, b: PITCH.width / 2 + spec.clearSide };
  let track: StadiumLayout['track'] = null;

  if (spec.stands) {
    // tribunas separadas, retas, com vão nos cantos
    const { a, b } = inner;
    const sideLen = PITCH.length / 2 + 0.3;
    const endLen = PITCH.width / 2 + 0.2;
    const paths: Record<StandSide, Path> = {
      main: straightPath(-sideLen, -b, sideLen, -b, [0, -1]),
      opposite: straightPath(sideLen, b, -sideLen, b, [0, 1]),
      left: straightPath(-a, endLen, -a, -endLen, [-1, 0]),
      right: straightPath(a, -endLen, a, endLen, [1, 0]),
    };
    for (const side of ['main', 'opposite', 'left', 'right'] as StandSide[]) {
      const stand = spec.stands[side];
      if (!stand || !stand.tiers.length) continue;
      const sec = sectionFrom(side, side, paths[side], stand.tiers);
      if (stand.roof !== 'none') {
        const kind = stand.roof === 'gable' ? 'gable' : 'cantilever';
        sec.roof = roofFor(kind, sec.path, sec, spec.roofCover);
      }
      sections.push(sec);
    }
    if (spec.cornerStands) sections.push(...cornerSections(spec, a, b, sideLen, endLen));
  } else {
    let path: Path;
    if (spec.plan === 'track') {
      // pista oficial de 400 m: retas de 84,39 m, curvas de raio interno 36,5 m, 8 raias de 1,22 m
      track = { straight: 8.439, radius: 3.65, lanes: 8, lane: 0.122 };
      const b = track.radius + track.lanes * track.lane + 0.3;
      inner = { a: track.straight / 2 + b, b };
      path = roundedRectPath(inner.a, inner.b, inner.b);
    } else if (spec.plan === 'oval') {
      const n = 2.4;
      // cresce até o canto do campo (com 2,5 m de folga) caber dentro do oval
      const cx = PITCH.length / 2 + 0.25;
      const cz = PITCH.width / 2 + 0.25;
      const s = Math.max(1, ((cx / inner.a) ** n + (cz / inner.b) ** n) ** (1 / n));
      inner = { a: inner.a * s, b: inner.b * s };
      path = superellipsePath(inner.a, inner.b, n, 136);
    } else {
      path = roundedRectPath(inner.a, inner.b, spec.cornerRadius);
    }
    if (spec.openEnd) path = cutPath(path, ([x]) => x > -inner.a * 0.55);
    const sec = sectionFrom('bowl', null, path, spec.tiers);
    if (spec.roof === 'ring') sec.roof = roofFor('ring', path, sec, spec.roofCover);
    if (spec.roof === 'main') {
      const main = cutPath(path, ([x, z]) => z < -inner.b * 0.7 && Math.abs(x) < inner.a * 0.62);
      sec.roof = roofFor('cantilever', main, sec, spec.roofCover);
    }
    sections.push(sec);
  }

  // medidas gerais
  let ex = inner.a;
  let ez = inner.b;
  for (const sec of sections) {
    const reach = (sec.roof ? Math.max(sec.roof.dOut, sec.dBack) : sec.dBack) + 0.25;
    sec.path.pts.forEach((_, i) => {
      const [x, z] = offsetPoint(sec.path, i, reach);
      ex = Math.max(ex, Math.abs(x));
      ez = Math.max(ez, Math.abs(z));
    });
  }
  const top = Math.max(...sections.map((s) => s.top));
  const roofTop = Math.max(top, ...sections.map((s) => (s.roof ? s.roof.hIn + 0.14 : 0)));
  const total = Math.max(...sections.map((s) => s.dBack));

  // fachada
  const facades = sections.map((s) => ({
    path: s.path,
    d: s.dBack + 0.03,
    height: s.roof && s.roof.kind !== 'gable' && !spec.stands ? s.roof.hOut : s.top,
  }));
  const pillars: StadiumLayout['pillars'] = [];
  if (spec.facade === 'pillars' && !spec.stands) {
    const f = facades[0];
    for (const p of sampleAlong(f.path, f.d + 0.1, 0.78)) {
      pillars.push({ x: p.x, z: p.z, rot: Math.atan2(p.nx, p.nz), h: f.height + 0.05 });
    }
  }

  // refletores
  const masts: Mast[] = [];
  const heads: LightHead[] = [];
  const strips: StadiumLayout['strips'] = [];
  let spots: V3[] = [];
  const aimAt = (x: number, z: number): V3 => [x * 0.15, 0, z * 0.15];
  const diag: V2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  if (spec.lights === 'towers') {
    const h = top + 1.8;
    for (const [sx, sz] of diag) {
      let x: number;
      let z: number;
      if (spec.stands) {
        x = sx * (PITCH.length / 2 + 0.95);
        z = sz * (inner.b + 0.55);
      } else {
        const sec = sections[0];
        const i = nearestNormal(sec.path, [sx / Math.SQRT2, sz / Math.SQRT2]);
        [x, z] = offsetPoint(sec.path, i, sec.dBack + 0.55);
      }
      masts.push({ base: [x, 0, z], height: h, lattice: true });
      heads.push({ pos: [x, h + 0.18, z], aim: aimAt(-x, -z), size: 0.9 });
      spots.push([x, h + 0.18, z]);
    }
  } else if (spec.lights === 'poles') {
    const sides = sections.filter((s) => s.side === 'main' || s.side === 'opposite');
    const zs = sides.length
      ? sides.map((s) => Math.sign(s.path.nrm[0][1]) * (inner.b + s.dBack + 0.3))
      : [-(inner.b + 1), inner.b + 1];
    if (zs.length === 1) zs.push(-zs[0]);
    for (const z of zs) {
      for (const x of [-4.2, 0, 4.2]) {
        const h = Math.max(1.9, top + 1.2);
        masts.push({ base: [x, 0, z], height: h, lattice: false });
        heads.push({ pos: [x, h + 0.1, z], aim: aimAt(-x, -z), size: 0.5 });
      }
    }
    spots = heads.filter((_, i) => i % 3 !== 1).map((h) => h.pos);
  } else if (spec.lights === 'rim') {
    const sec = sections[0];
    for (const p of sampleAlong(sec.path, sec.dBack - 0.05, 3.1)) {
      const h = sec.top + 0.75;
      masts.push({ base: [p.x, sec.top - 0.1, p.z], height: 0.85, lattice: false });
      heads.push({ pos: [p.x, h, p.z], aim: aimAt(-p.x, -p.z), size: 0.55 });
    }
    for (const [sx, sz] of diag) {
      const i = nearestNormal(sec.path, [sx / Math.SQRT2, sz / Math.SQRT2]);
      const [x, z] = offsetPoint(sec.path, i, sec.dBack);
      spots.push([x, sec.top + 0.8, z]);
    }
  } else {
    // anel na cobertura ou faixa na frente de cada telhado
    for (const sec of sections) {
      if (!sec.roof || sec.roof.kind === 'gable') continue;
      strips.push({ path: sec.roof.path, d: sec.roof.dIn + 0.06, h: sec.roof.hIn - 0.1 });
    }
    const ringSec = sections.find((s) => s.roof);
    if (ringSec?.roof && !spec.stands) {
      for (const [sx, sz] of diag) {
        const i = nearestNormal(ringSec.roof.path, [sx / Math.SQRT2, sz / Math.SQRT2]);
        const [x, z] = offsetPoint(ringSec.roof.path, i, ringSec.roof.dIn + 0.1);
        spots.push([x, ringSec.roof.hIn - 0.1, z]);
      }
    } else {
      for (const sec of sections.filter((s) => s.roof && s.roof.kind !== 'gable')) {
        const r = sec.roof!;
        const ends = [0, r.path.pts.length - 1].map((i) => offsetPoint(r.path, i, r.dIn));
        for (const [x, z] of ends) spots.push([x, r.hIn - 0.1, z]);
      }
      spots = spots.slice(0, 4);
    }
    if (!spots.length) {
      // sem telhado nenhum (não deveria acontecer): torres de reserva
      for (const [sx, sz] of diag) spots.push([sx * (ex + 0.4), top + 1.6, sz * (ez + 0.4)]);
    }
  }

  // telões
  const screens: ScreenGeom[] = [];
  const bowl = spec.stands ? null : sections[0];
  if (spec.screen === 'hung' && bowl?.roof) {
    // um telão atrás de cada gol, preso na borda da cobertura
    for (const dir of [
      [1, 0],
      [-1, 0],
    ] as V2[]) {
      const i = nearestNormal(bowl.roof.path, dir);
      const [x, z] = offsetPoint(bowl.roof.path, i, bowl.roof.dIn + 0.35);
      screens.push({
        pos: [x, bowl.roof.hIn - 0.55, z],
        rotY: toCenter(x, z),
        w: 1.5,
        h: 0.62,
        legs: 0,
      });
    }
  } else if (bowl && (spec.screen === 'end' || spec.screen === 'hung')) {
    const i = nearestNormal(bowl.path, [-1, 0]);
    if (bowl.roof && bowl.roof.kind === 'ring') {
      const [x, z] = offsetPoint(bowl.path, i, bowl.roof.dIn + 0.4);
      screens.push({
        pos: [x, bowl.roof.hIn - 0.6, z],
        rotY: Math.PI / 2,
        w: 2.2,
        h: 0.75,
        legs: 0,
      });
    } else {
      const [x, z] = offsetPoint(bowl.path, i, bowl.dBack - 0.1);
      screens.push({
        pos: [x, bowl.top + 0.75, z],
        rotY: Math.PI / 2,
        w: 2.2,
        h: 0.75,
        legs: 0.75,
      });
    }
  } else if (spec.screen === 'corner') {
    const x = -(PITCH.length / 2 + 0.85);
    const z = -(inner.b + 0.45);
    screens.push({ pos: [x, 0.95, z], rotY: toCenter(x, z), w: 1.2, h: 0.5, legs: 0.7 });
  } else {
    // placar simples: em cima do fundo direito ou, sem arquibancada ali, no chão
    const right = bowl ?? sections.find((s) => s.side === 'right');
    if (right) {
      const i = right.side ? 0 : nearestNormal(right.path, [1, 0]);
      const [x] = offsetPoint(right.path, i, right.dBack - 0.05);
      screens.push({
        pos: [x, right.top + 0.5, 0],
        rotY: -Math.PI / 2,
        w: 1.1,
        h: 0.42,
        legs: 0.5,
      });
    } else {
      const x = inner.a + 0.5;
      screens.push({ pos: [x, 0.75, 0], rotY: -Math.PI / 2, w: 1.0, h: 0.4, legs: 0.55 });
    }
  }

  // vista da arquibancada: sentado no meio do anel de cima da tribuna oposta
  // (abaixo das treliças da cobertura)
  const opposite = sections.find((s) => s.side === 'opposite') ?? sections[0];
  const oppIdx = opposite.side ? 0 : nearestNormal(opposite.path, [0, 1]);
  const oppTier = opposite.tiers[opposite.tiers.length - 1];
  const row = Math.floor(oppTier.rows * 0.6);
  const [eyeX, eyeZ] = offsetPoint(opposite.path, oppIdx, oppTier.d0 + (row + 0.3) * oppTier.step);
  const standsEye: V3 = [
    opposite.side ? 1.2 : eyeX + 1.2,
    oppTier.h0 + row * oppTier.rise + 0.23,
    eyeZ,
  ];

  const surroundings = surroundingsFor(ex, ez, rand);

  return {
    sections,
    inner,
    extent: { x: ex, z: ez },
    outerW: ex * 2,
    outerH: ez * 2,
    top,
    roofTop,
    total,
    facades,
    pillars,
    masts,
    heads,
    strips,
    spots: spots.slice(0, 4),
    screens,
    standsEye,
    track,
    surroundings,
  };
}

// --- Entorno -------------------------------------------------------------------

function surroundingsFor(ex: number, ez: number, rand: () => number): Surroundings {
  const plaza = { a: ex + 1.3, b: ez + 1.3, r: Math.min(ex, ez) * 0.6 };
  const flip = rand() < 0.5 ? 1 : -1;
  const streets: Surroundings['streets'] = [
    { x: 0, z: flip * (plaza.b + 1.1), length: 90, width: 0.9, along: 'x' },
    { x: -flip * (plaza.a + 1.4), z: 0, length: 90, width: 0.75, along: 'z' },
  ];
  // estacionamento do lado sem rua
  const pw = 4.2;
  const pd = Math.min(ez * 1.6, 7);
  const parking = { x: flip * (plaza.a + 0.3 + pw / 2), z: -flip * 0.6, w: pw, d: pd };
  const cars: Surroundings['cars'] = [];
  const stall = 0.27;
  for (let col = 0; col < 3; col++) {
    const cx = parking.x - pw / 2 + 0.55 + col * 1.5;
    for (let k = 0; k < Math.floor(pd / stall) - 1; k++) {
      if (rand() > 0.62) continue;
      const cz = parking.z - pd / 2 + stall * (k + 1);
      cars.push({ x: cx, z: cz, rot: Math.PI / 2, color: Math.floor(rand() * 6) });
    }
  }
  const trees: Surroundings['trees'] = [];
  const free = (x: number, z: number) => {
    const inPlaza = Math.abs(x) < plaza.a + 0.4 && Math.abs(z) < plaza.b + 0.4;
    const inPark = Math.abs(x - parking.x) < pw / 2 + 0.4 && Math.abs(z - parking.z) < pd / 2 + 0.4;
    const onStreet = streets.some((s) =>
      s.along === 'x' ? Math.abs(z - s.z) < s.width : Math.abs(x - s.x) < s.width,
    );
    return !inPlaza && !inPark && !onStreet;
  };
  // fileira na beira da esplanada + bosque solto mais longe
  for (let i = 0; i < 160 && trees.length < 90; i++) {
    const ang = rand() * Math.PI * 2;
    const ring = i < 50 ? 1.2 + rand() * 1.4 : 2.5 + rand() * 10;
    const x = Math.cos(ang) * (plaza.a + ring);
    const z = Math.sin(ang) * (plaza.b + ring);
    if (!free(x, z)) continue;
    trees.push({ x, z, s: 0.7 + rand() * 0.6, kind: rand() < 0.3 ? 1 : 0 });
  }
  return { plaza, streets, parking, cars, trees };
}

// --- Cadeiras ------------------------------------------------------------------

export interface SeatSlots {
  /** x, y, z, rotação (costas para fora), anel: 5 números por cadeira. */
  data: Float32Array;
  count: number;
}

/**
 * Uma cadeira a cada `spacing` em cada degrau, com escadas a cada 16 lugares.
 * A torcida senta nessas mesmas cadeiras.
 */
export function seatSlots(layout: StadiumLayout, spacing = 0.075): SeatSlots {
  const out: number[] = [];
  for (const sec of layout.sections) {
    sec.tiers.forEach((t, ti) => {
      for (let r = 0; r < t.rows; r++) {
        const d = t.d0 + r * t.step + t.step * 0.42;
        const h = t.h0 + r * t.rise;
        for (const p of sampleAlong(sec.path, d, spacing, 16)) {
          out.push(p.x, h, p.z, Math.atan2(p.nx, p.nz), ti);
        }
      }
    });
  }
  return { data: Float32Array.from(out), count: out.length / 5 };
}
