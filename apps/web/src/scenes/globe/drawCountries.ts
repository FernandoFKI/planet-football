import { geoEquirectangular, geoPath } from 'd3-geo';
import type { Feature, Geometry } from 'geojson';
import type { Country } from '../../features/explore/countries';
import type { Bounds } from '../../features/explore/geoItems';
import { landColor, type GlobePalette } from './theme';

/** Resolução padrão dos remendos de destaque, em pixels por grau. */
export const PX_PER_DEG = 4096 / 360;
const DEG = Math.PI / 180;

/**
 * Textura base: oceano, grade e o preenchimento de cada país.
 * Sem contornos: as fronteiras são linhas vetoriais (GlobeLines), nítidas em qualquer zoom.
 * Com `focusId`, os outros países ficam num cinza de papel. Com `highlight`
 * (ISO alfa-2 dos clubes de uma continental), só esses ficam coloridos.
 */
export function drawBaseMap(
  canvas: HTMLCanvasElement,
  countries: Country[],
  focusId: string | null,
  t: GlobePalette,
  highlight: ReadonlySet<string> = new Set(),
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const projection = geoEquirectangular()
    .scale(width / (2 * Math.PI))
    .translate([width / 2, height / 2]);
  const path = geoPath(projection, ctx);

  ctx.fillStyle = t.ocean;
  ctx.fillRect(0, 0, width, height);

  for (const c of countries) {
    // O país em foco é desenhado por um remendo em alta resolução (ou pelos estados);
    // na base ele fica cor de oceano para não vazar um halo borrado no litoral.
    if (c.id === focusId) continue;
    ctx.beginPath();
    path(c.feature);
    const muted = focusId || (highlight.size > 0 && !(c.iso2 && highlight.has(c.iso2)));
    ctx.fillStyle = muted ? t.landMuted : landColor(t, c.colorIndex);
    ctx.fill();
    // sangria mínima da própria cor para não aparecer fresta de oceano entre vizinhos
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export interface PatchLayout {
  west: number;
  north: number;
  width: number;
  height: number;
  pxWidth: number;
  pxHeight: number;
  phiStart: number;
  phiLength: number;
  thetaStart: number;
  thetaLength: number;
}

const PADDING_DEG = 0.6;
/** Limite de segurança para o lado do canvas (GPUs costumam aceitar 4096+). */
const MAX_PX = 4096;

/** Calcula o pedaço de esfera que cobre uma caixa delimitadora. */
export function patchLayout(bounds: Bounds, pxPerDeg = PX_PER_DEG): PatchLayout {
  const [[w, s], [e, n]] = bounds;
  let width = (e >= w ? e - w : e + 360 - w) + PADDING_DEG * 2;
  width = Math.min(width, 360);
  const west = width >= 360 ? -180 : w - PADDING_DEG;
  const north = Math.min(90, n + PADDING_DEG);
  const south = Math.max(-90, s - PADDING_DEG);
  const height = north - south;
  const density = Math.min(pxPerDeg, MAX_PX / width, MAX_PX / height);

  return {
    west,
    north,
    width,
    height,
    pxWidth: Math.max(2, Math.ceil(width * density)),
    pxHeight: Math.max(2, Math.ceil(height * density)),
    phiStart: (west + 180) * DEG,
    phiLength: width * DEG,
    thetaStart: (90 - north) * DEG,
    thetaLength: height * DEG,
  };
}

export interface PatchStyle {
  /** Uma cor para todas as feições, ou uma por feição. */
  fill: string | string[];
}

/** Desenha só os preenchimentos, com fundo transparente, no canvas do remendo. */
export function drawPatch(
  canvas: HTMLCanvasElement,
  features: Feature<Geometry>[],
  layout: PatchLayout,
  style: PatchStyle,
) {
  canvas.width = layout.pxWidth;
  canvas.height = layout.pxHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // pixels por grau efetivos (podem ter sido reduzidos pelo MAX_PX)
  const density = layout.pxWidth / layout.width;
  const centerLon = layout.west + layout.width / 2;
  const projection = geoEquirectangular()
    .scale(density / DEG)
    .translate([layout.pxWidth / 2, layout.north * density])
    .rotate([-centerLon, 0]);
  const path = geoPath(projection, ctx);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineJoin = 'round';
  features.forEach((f, i) => {
    const color = Array.isArray(style.fill) ? style.fill[i] : style.fill;
    ctx.beginPath();
    path(f);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = color; // fecha frestas entre vizinhos
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}
