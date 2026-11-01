import { useEffect, useMemo } from 'react';
import { CanvasTexture, SphereGeometry, SRGBColorSpace } from 'three';
import type { Country } from '../../features/explore/countries';
import { drawCountryPatch, patchLayout } from './drawCountries';

interface CountryHighlightProps {
  country: Country;
  fill: string;
  stroke: string;
  lineWidth: number;
  /** Raio levemente acima da superfície, para ficar por cima do mapa base. */
  radius: number;
}

/**
 * Destaque de um país: um pedaço de esfera do tamanho da caixa do país,
 * com uma textura pequena só dele. Trocar de país custa um canvas pequeno,
 * não o mapa inteiro.
 */
export function CountryHighlight({ country, fill, stroke, lineWidth, radius }: CountryHighlightProps) {
  const { geometry, texture } = useMemo(() => {
    const layout = patchLayout(country);
    const canvas = document.createElement('canvas');
    drawCountryPatch(canvas, country, layout, fill, stroke, lineWidth);

    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;

    const geo = new SphereGeometry(
      radius,
      Math.max(4, Math.ceil(layout.width / 2)),
      Math.max(4, Math.ceil(layout.height / 2)),
      layout.phiStart,
      layout.phiLength,
      layout.thetaStart,
      layout.thetaLength,
    );
    return { geometry: geo, texture: tex };
  }, [country, fill, stroke, lineWidth, radius]);

  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );

  return (
    <mesh geometry={geometry} raycast={() => null} renderOrder={1}>
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.95} />
    </mesh>
  );
}
