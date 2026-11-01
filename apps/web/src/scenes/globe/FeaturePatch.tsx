import { useEffect, useMemo } from 'react';
import { CanvasTexture, SphereGeometry, SRGBColorSpace } from 'three';
import type { Feature, Geometry } from 'geojson';
import type { Bounds } from '../../features/explore/geoItems';
import { drawPatch, patchLayout, PX_PER_DEG } from './drawCountries';

interface FeaturePatchProps {
  features: Feature<Geometry>[];
  /** Uma cor para todas as feições, ou uma por feição. */
  fill: string | string[];
  bounds: Bounds;
  /** Raio levemente acima da superfície; quanto maior, mais "por cima". */
  radius: number;
  /** Resolução da textura em pixels por grau. */
  pxPerDeg?: number;
  opacity?: number;
}

/**
 * Remendo de esfera do tamanho da caixa das feições, com uma textura só delas
 * (preenchimento). Contornos ficam a cargo das linhas vetoriais.
 */
export function FeaturePatch({
  features,
  fill,
  bounds,
  radius,
  pxPerDeg = PX_PER_DEG,
  opacity = 1,
}: FeaturePatchProps) {
  const fillKey = Array.isArray(fill) ? fill.join() : fill;
  const { geometry, texture } = useMemo(() => {
    const layout = patchLayout(bounds, pxPerDeg);
    const canvas = document.createElement('canvas');
    drawPatch(canvas, features, layout, { fill });
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    const geo = new SphereGeometry(
      radius,
      Math.max(4, Math.ceil(layout.width)),
      Math.max(4, Math.ceil(layout.height)),
      layout.phiStart,
      layout.phiLength,
      layout.thetaStart,
      layout.thetaLength,
    );
    return { geometry: geo, texture: tex };
    // fillKey representa o conteúdo de `fill`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features, fillKey, bounds, radius, pxPerDeg]);

  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );

  return (
    <mesh geometry={geometry} raycast={() => null} renderOrder={Math.round(radius * 10000)}>
      <meshStandardMaterial
        map={texture}
        transparent
        opacity={opacity}
        depthWrite={false}
        roughness={1}
        metalness={0}
      />
    </mesh>
  );
}
