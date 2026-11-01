import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import type { MultiLineString } from 'geojson';
import { latLonToVector3 } from '../../utils/geo';

/** Densifica segmentos longos para a linha acompanhar a curvatura da esfera. */
const MAX_STEP_DEG = 1;

/** MultiLineString (lon/lat) → pares de pontos 3D para LineSegments. */
export function toSegments(lines: MultiLineString, radius: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const line of lines.coordinates) {
    for (let i = 1; i < line.length; i++) {
      const [lon0, lat0] = line[i - 1];
      const [lon1, lat1] = line[i];
      let dLon = lon1 - lon0;
      if (Math.abs(dLon) > 180) dLon -= Math.sign(dLon) * 360; // cruza o antimeridiano
      const steps = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(dLon), Math.abs(lat1 - lat0)) / MAX_STEP_DEG),
      );
      let prev = latLonToVector3(lat0, lon0, radius);
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const next = latLonToVector3(lat0 + (lat1 - lat0) * f, lon0 + dLon * f, radius);
        out.push([prev.x, prev.y, prev.z], [next.x, next.y, next.z]);
        prev = next;
      }
    }
  }
  return out;
}

interface GlobeLinesProps {
  lines: MultiLineString;
  color: string;
  /** Espessura em pixels de tela (fica nítida em qualquer zoom). */
  width: number;
  radius: number;
  opacity?: number;
}

export function GlobeLines({ lines, color, width, radius, opacity = 1 }: GlobeLinesProps) {
  const points = useMemo(() => toSegments(lines, radius), [lines, radius]);
  if (!points.length) return null;
  return (
    <Line
      points={points}
      segments
      color={color}
      lineWidth={width}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={false}
      raycast={() => null}
      renderOrder={Math.round(radius * 10000) + 1}
    />
  );
}

/** MultiLineString → uma polilinha 3D por linha (sem emendas: sem efeito tracejado). */
export function toPolylines(lines: MultiLineString, radius: number): [number, number, number][][] {
  return lines.coordinates.map((line) => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < line.length; i++) {
      const [lon1, lat1] = line[i];
      if (i === 0) {
        const v = latLonToVector3(lat1, lon1, radius);
        out.push([v.x, v.y, v.z]);
        continue;
      }
      const [lon0, lat0] = line[i - 1];
      const steps = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(lon1 - lon0), Math.abs(lat1 - lat0)) / MAX_STEP_DEG),
      );
      for (let s = 1; s <= steps; s++) {
        const f = s / steps;
        const v = latLonToVector3(lat0 + (lat1 - lat0) * f, lon0 + (lon1 - lon0) * f, radius);
        out.push([v.x, v.y, v.z]);
      }
    }
    return out;
  });
}

/** Linhas longas e contínuas (ex.: grade de meridianos), com transparência uniforme. */
export function GlobePolylines({ lines, color, width, radius, opacity = 1 }: GlobeLinesProps) {
  const polylines = useMemo(() => toPolylines(lines, radius), [lines, radius]);
  return (
    <>
      {polylines.map((points, i) => (
        <Line
          key={i}
          points={points}
          color={color}
          lineWidth={width}
          transparent={opacity < 1}
          opacity={opacity}
          depthWrite={false}
          raycast={() => null}
        />
      ))}
    </>
  );
}
