import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Shape,
  ShapeGeometry,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { offsetPoint, pathLengths, type Path, type V2 } from './layout';
import type { Marking } from './pitchMarkings';

/**
 * Geometrias do estádio procedural, todas juntadas em poucas malhas (uma
 * chamada de desenho por material).
 */

export interface SweepEdge {
  a: V2;
  b: V2;
  /** Cor do lado (cores de vértice) ou null quando o material tem a cor. */
  color: Color | null;
}

/**
 * "Varre" um perfil em (d, h) ao longo do contorno: cada lado do perfil vira
 * uma faixa em volta do estádio. Perfil fechado tem normais para fora; aberto,
 * normais à direita do sentido do perfil (para fora numa parede que sobe).
 */
export function sweep(
  path: Path,
  edges: SweepEdge[],
  opts: { closedProfile?: boolean; uv?: { u: number; v: number }; caps?: Color | null } = {},
) {
  const closedProfile = opts.closedProfile ?? true;
  // sentido do perfil: área com sinal (d para a direita, h para cima)
  let area = 0;
  for (const e of edges) area += e.a[0] * e.b[1] - e.b[0] * e.a[1];
  const sign = closedProfile ? (area > 0 ? 1 : -1) : 1;

  const n = path.pts.length;
  const segs = path.closed ? n : n - 1;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const lens = opts.uv ? pathLengths(path) : null;
  const profLen: number[] = [0];
  for (const e of edges)
    profLen.push(profLen[profLen.length - 1] + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]));

  const P = (i: number, [d, h]: V2) => {
    const [x, z] = offsetPoint(path, i % n, d);
    return [x, h, z];
  };
  const N = (i: number, nd: number, nh: number) => {
    const [nx, nz] = path.nrm[i % n];
    const v = new Vector3(nx * nd, nh, nz * nd).normalize();
    return [v.x, v.y, v.z];
  };
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();

  edges.forEach((e, ei) => {
    const dd = e.b[0] - e.a[0];
    const dh = e.b[1] - e.a[1];
    const len = Math.hypot(dd, dh) || 1;
    const nd = (sign * dh) / len;
    const nh = (-sign * dd) / len;
    for (let i = 0; i < segs; i++) {
      const j = i + 1;
      const quad = [P(i, e.a), P(j, e.a), P(j, e.b), P(i, e.b)];
      const norms = [N(i, nd, nh), N(j, nd, nh), N(j, nd, nh), N(i, nd, nh)];
      const uvs = lens
        ? [
            [lens[i] / opts.uv!.u, profLen[ei] / opts.uv!.v],
            [lens[j] / opts.uv!.u, profLen[ei] / opts.uv!.v],
            [lens[j] / opts.uv!.u, profLen[ei + 1] / opts.uv!.v],
            [lens[i] / opts.uv!.u, profLen[ei + 1] / opts.uv!.v],
          ]
        : null;
      // ordem dos triângulos de acordo com a normal (lado da frente para fora)
      a.fromArray(quad[0]);
      b.fromArray(quad[1]);
      c.fromArray(quad[2]);
      const face = b.sub(a).cross(c.sub(a));
      const flip = face.dot(new Vector3(...norms[0])) < 0;
      const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const k of order) {
        pos.push(...quad[k]);
        nor.push(...norms[k]);
        if (e.color) col.push(e.color.r, e.color.g, e.color.b);
        if (uvs) uv.push(...uvs[k]);
      }
    }
  });

  // tampas nas pontas de um trecho aberto (ferradura, tribuna reta)
  if (!path.closed && closedProfile && opts.caps !== undefined) {
    const contour = edges.map((e) => new Vector2(e.a[0], e.a[1]));
    const tris = ShapeUtils.triangulateShape(contour, []);
    for (const end of [0, n - 1]) {
      const other = end === 0 ? 1 : n - 2;
      const [x0, z0] = path.pts[end];
      const [x1, z1] = path.pts[other];
      const out = new Vector3(x0 - x1, 0, z0 - z1).normalize();
      for (const t of tris) {
        const pts = t.map((k) => P(end, [contour[k].x, contour[k].y]));
        a.fromArray(pts[0]);
        b.fromArray(pts[1]);
        c.fromArray(pts[2]);
        const flip = b.sub(a).cross(c.sub(a)).dot(out) < 0;
        for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
          pos.push(...pts[k]);
          nor.push(out.x, out.y, out.z);
          if (opts.caps) col.push(opts.caps.r, opts.caps.g, opts.caps.b);
          if (lens) uv.push(0, 0);
        }
      }
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  if (col.length === pos.length) g.setAttribute('color', new Float32BufferAttribute(col, 3));
  if (lens) g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** Junta geometrias com os mesmos atributos (descarta as originais). */
export function merge(list: BufferGeometry[]) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(parts, false) ?? new BufferGeometry();
  list.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  return merged;
}

/** Caixa fina de (x1,y1) a (x2,y2) no plano local x-y (vigas de treliça). */
export function beam(x1: number, y1: number, x2: number, y2: number, t: number, depth = t) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const g = new BoxGeometry(len, t, depth);
  g.rotateZ(Math.atan2(y2 - y1, x2 - x1));
  g.translate((x1 + x2) / 2, (y1 + y2) / 2, 0);
  return g;
}

/** Pinta todos os vértices de uma cor (para juntar peças de cores diferentes). */
export function tint(g: BufferGeometry, color: Color) {
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}

/**
 * Treliça de uma cobertura em balanço, no plano local (x = distância para
 * fora, y = altura): banzo de cima, banzo de baixo, montantes e diagonais.
 */
export function roofTruss(dIn: number, hIn: number, dOut: number, hOut: number) {
  const parts: BufferGeometry[] = [];
  const depth = 0.32;
  const yTop = (x: number) => hIn + ((x - dIn) / (dOut - dIn)) * (hOut - hIn) - 0.05;
  const yBot = (x: number) => yTop(x) - 0.04 - ((x - dIn) / (dOut - dIn)) * depth;
  parts.push(beam(dIn, yTop(dIn), dOut, yTop(dOut), 0.025));
  parts.push(beam(dIn, yBot(dIn), dOut, yBot(dOut), 0.022));
  const panels = Math.max(3, Math.round((dOut - dIn) / 0.5));
  for (let k = 0; k <= panels; k++) {
    const x = dIn + ((dOut - dIn) * k) / panels;
    parts.push(beam(x, yBot(x), x, yTop(x), 0.014));
    if (k < panels) {
      const x2 = dIn + ((dOut - dIn) * (k + 1)) / panels;
      parts.push(
        k % 2 ? beam(x, yBot(x), x2, yTop(x2), 0.012) : beam(x, yTop(x), x2, yBot(x2), 0.012),
      );
    }
  }
  return merge(parts);
}

/** Torre de refletor treliçada, afinando para cima. */
export function latticeTower(height: number) {
  const parts: BufferGeometry[] = [];
  const base = 0.16;
  const topW = 0.06;
  const w = (y: number) => base + (topW - base) * (y / height);
  const corners: V2[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sz] of corners) {
    const g = new CylinderGeometry(0.012, 0.016, height, 4, 1, true);
    // perna inclinada: do canto da base ao canto do topo
    const m = new Matrix4().makeTranslation(0, height / 2, 0);
    g.applyMatrix4(m);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) + sx * w(y));
      pos.setZ(i, pos.getZ(i) + sz * w(y));
    }
    parts.push(g.toNonIndexed());
    g.dispose();
  }
  const levels = Math.max(3, Math.round(height / 0.45));
  for (let k = 0; k < levels; k++) {
    const y0 = (height * k) / levels;
    const y1 = (height * (k + 1)) / levels;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f];
      const [bx, bz] = corners[(f + 1) % 4];
      const p0 = new Vector3(ax * w(y0), y0, az * w(y0));
      const p1 = new Vector3(bx * w(y1), y1, bz * w(y1));
      const len = p0.distanceTo(p1);
      const g = new BoxGeometry(0.008, len, 0.008);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const dir = p1.clone().sub(p0).normalize();
      const q = new Matrix4().lookAt(new Vector3(), dir, new Vector3(0, 0, 1));
      g.applyMatrix4(new Matrix4().makeRotationX(Math.PI / 2));
      g.applyMatrix4(q);
      g.translate(mid.x, mid.y, mid.z);
      parts.push(g.toNonIndexed());
      g.dispose();
    }
  }
  return merge(parts);
}

/** Árvore low-poly: copa (esfera facetada ou cone) e tronco, com cores de vértice. */
export function treeGeometry(kind: number) {
  const trunk = tint(
    new CylinderGeometry(0.035, 0.05, 0.36, 5).translate(0, 0.18, 0),
    new Color('#6B4E36'),
  );
  const crown =
    kind === 1
      ? new ConeGeometry(0.3, 0.85, 6).translate(0, 0.75, 0)
      : new IcosahedronGeometry(0.36, 0).translate(0, 0.62, 0);
  tint(crown, new Color(kind === 1 ? '#3F7A4A' : '#5C9A4E'));
  return merge([trunk, crown]);
}

/** Carro de brinquedo: carroceria e cabine. */
export function carGeometry() {
  const body = tint(new BoxGeometry(0.42, 0.09, 0.18).translate(0, 0.07, 0), new Color('#FFFFFF'));
  const cabin = tint(
    new BoxGeometry(0.22, 0.07, 0.16).translate(-0.02, 0.15, 0),
    new Color('#C9D3DA'),
  );
  return merge([body, cabin]);
}

/** Cadeira: assento e encosto (o encosto fica em +z local). */
export function seatGeometry() {
  const pan = new BoxGeometry(0.046, 0.01, 0.04).translate(0, 0.022, -0.004);
  const back = new BoxGeometry(0.046, 0.042, 0.008).translate(0, 0.04, 0.018);
  return merge([pan, back]);
}

/** Linhas do campo (metros → unidade 1 = 10 m), numa malha só, um pouco acima da grama. */
export function markingsGeometry(markings: Marking[], width = 0.12) {
  const pos: number[] = [];
  const s = 0.1;
  const w = (width / 2) * s;
  const y = 0;
  const quad = (ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const px = (-dz / len) * w;
    const pz = (dx / len) * w;
    const p = [
      [ax + px, az + pz],
      [bx + px, bz + pz],
      [bx - px, bz - pz],
      [ax - px, az - pz],
    ];
    // virado para cima (y+)
    for (const k of [0, 1, 2, 0, 2, 3]) pos.push(p[k][0], y, p[k][1]);
  };
  for (const m of markings) {
    if (m.kind === 'line') {
      const ax = m.x1 * s;
      const az = m.z1 * s;
      const bx = m.x2 * s;
      const bz = m.z2 * s;
      if (m.dashed) {
        const len = Math.hypot(bx - ax, bz - az);
        const dashes = Math.max(1, Math.floor(len / 0.06));
        for (let k = 0; k < dashes; k += 2) {
          const t0 = k / dashes;
          const t1 = Math.min(1, (k + 1) / dashes);
          quad(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1);
        }
      } else quad(ax, az, bx, bz);
    } else if (m.kind === 'arc') {
      const segs = Math.max(6, Math.ceil(((m.a1 - m.a0) * m.r) / 0.6));
      for (let k = 0; k < segs; k++) {
        const t0 = m.a0 + ((m.a1 - m.a0) * k) / segs;
        const t1 = m.a0 + ((m.a1 - m.a0) * (k + 1)) / segs;
        quad(
          (m.cx + m.r * Math.cos(t0)) * s,
          (m.cz + m.r * Math.sin(t0)) * s,
          (m.cx + m.r * Math.cos(t1)) * s,
          (m.cz + m.r * Math.sin(t1)) * s,
        );
      }
    } else {
      const segs = 10;
      for (let k = 0; k < segs; k++) {
        const t0 = (k / segs) * Math.PI * 2;
        const t1 = ((k + 1) / segs) * Math.PI * 2;
        const c = [m.cx * s, m.cz * s];
        const r = m.r * s;
        const tri = [
          c,
          [c[0] + r * Math.cos(t0), c[1] + r * Math.sin(t0)],
          [c[0] + r * Math.cos(t1), c[1] + r * Math.sin(t1)],
        ];
        for (const k2 of [0, 2, 1]) pos.push(tri[k2][0], y, tri[k2][1]);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Área plana dentro de um contorno (grama, esplanada), com UV em unidades do mundo. */
export function fillGeometry(outer: V2[], holes: V2[][] = []) {
  // ShapeGeometry fica no plano x-y; com y = -z, a rotação -90° em x põe no chão
  const shape = new Shape(outer.map(([x, z]) => new Vector2(x, -z)));
  for (const h of holes) shape.holes.push(new Shape(h.map(([x, z]) => new Vector2(x, -z))));
  const g = new ShapeGeometry(shape, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** Anel fino ao longo de um contorno (raias da pista, faixas). */
export function ringStrip(path: Path, d: number, width: number) {
  const n = path.pts.length;
  const pos: number[] = [];
  const last = path.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    const p = [
      offsetPoint(path, i, d - width / 2),
      offsetPoint(path, j, d - width / 2),
      offsetPoint(path, j, d + width / 2),
      offsetPoint(path, i, d + width / 2),
    ];
    const ax = p[1][0] - p[0][0];
    const az = p[1][1] - p[0][1];
    const bx = p[3][0] - p[0][0];
    const bz = p[3][1] - p[0][1];
    // y da normal = az*bx - ax*bz
    const up = az * bx - ax * bz > 0;
    for (const k of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(p[k][0], 0, p[k][1]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
