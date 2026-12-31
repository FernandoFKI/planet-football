import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { geoGraticule10 } from 'd3-geo';
import type { MultiLineString } from 'geojson';
import type { Country, World } from '../../features/explore/countries';
import { findItemAt } from '../../features/explore/geoItems';
import type { Lod, Region } from '../../features/explore/regions';
import type { GlobeQuality } from '../../utils/device';
import { uvToLonLat } from '../../utils/geo';
import { drawBaseMap } from './drawCountries';
import { FeaturePatch } from './FeaturePatch';
import { GlobeLines, GlobePolylines } from './GlobeLines';
import { landColor, regionColor, type GlobePalette } from './theme';

/** Arrasto (em px) a partir do qual soltar o botão não é clique: girar o globo não navega. */
const CLICK_TOLERANCE = 6;

/** Clique de verdade: apertou no próprio canvas e soltou quase no mesmo lugar. */
export function isPress(
  down: { x: number; y: number; onCanvas: boolean } | null,
  up: { x: number; y: number },
) {
  return !!down && down.onCanvas && Math.hypot(up.x - down.x, up.y - down.y) < CLICK_TOLERANCE;
}
/** Distâncias da câmera para trocar o nível de detalhe (com folga para não piscar). */
const LOD_IN = 1.7;
const LOD_OUT = 1.85;

const GRATICULE = geoGraticule10() as MultiLineString;

// Camadas, de baixo para cima (raio da esfera).
const R = {
  regions: 1.0015,
  hover: 1.0025,
  selected: 1.0032,
  borders: 1.004,
  outline: 1.0045,
};

export interface EarthProps {
  world: World | null;
  regions: Region[];
  /** Linhas dos estados do país aberto, por nível de detalhe. */
  regionLines: {
    outline: Record<Lod, MultiLineString>;
    inner: Record<Lod, MultiLineString>;
  } | null;
  hoveredCountry: Country | null;
  hoveredRegion: Region | null;
  selectedCountry: Country | null;
  selectedRegion: Region | null;
  onHover: (hover: { country: Country | null; region: Region | null }) => void;
  onSelectCountry: (country: Country) => void;
  onSelectRegion: (region: Region) => void;
  /** Cores do globo no tema atual (claro ou à noite). */
  palette: GlobePalette;
  /** ISO alfa-2 dos países em destaque (clubes de uma competição continental). */
  highlightCountries?: string[];
}

export function Earth({
  world,
  regions,
  regionLines,
  hoveredCountry,
  hoveredRegion,
  selectedCountry,
  selectedRegion,
  onHover,
  onSelectCountry,
  onSelectRegion,
  palette: t,
  quality,
  highlightCountries,
}: EarthProps & { quality: GlobeQuality }) {
  const countries = useMemo(() => world?.countries ?? [], [world]);

  const canvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = quality.textureWidth;
    c.height = quality.textureWidth / 2;
    return c;
  }, [quality.textureWidth]);

  const texture = useMemo(() => {
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [canvas]);

  // A base só é redesenhada quando o país em foco ou o tema mudam (não no hover).
  const focusId = selectedCountry?.id ?? null;
  const invalidate = useThree((s) => s.invalidate);
  const highlightKey = (highlightCountries ?? []).join(',');
  useEffect(() => {
    const highlight = new Set(highlightKey ? highlightKey.split(',') : []);
    drawBaseMap(canvas, countries, focusId, t, highlight);
    texture.needsUpdate = true;
    invalidate(); // globo sob demanda: mostra a textura nova
  }, [canvas, texture, countries, focusId, t, invalidate, highlightKey]);

  useEffect(() => () => texture.dispose(), [texture]);

  const [lod, setLod] = useState<Lod>('low');
  useFrame(({ camera }) => {
    const d = camera.position.length();
    if (lod === 'low' && d < LOD_IN) setLod('medium');
    else if (lod === 'medium' && d > LOD_OUT) setLod('low');
  });
  const featureOf = (r: Region) => (lod === 'medium' ? r.featureDetailed : r.feature);

  const regionLayer = useMemo(
    () => ({
      features: regions.map((r) => (lod === 'medium' ? r.featureDetailed : r.feature)),
      fills: regions.map((r) => regionColor(t, r.colorIndex)),
    }),
    [regions, lod, t],
  );

  // ---------- interação ----------

  const lastHover = useRef<string | null>(null);

  // Onde o ponteiro foi apertado. Na captura da janela, para valer mesmo quando
  // o aperto foi num alfinete (que não deixa o evento chegar ao canvas).
  const canvasEl = useThree((s) => s.gl.domElement);
  const down = useRef<{ x: number; y: number; onCanvas: boolean } | null>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      down.current = { x: e.clientX, y: e.clientY, onCanvas: e.target === canvasEl };
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [canvasEl]);

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    if (!e.uv) return { country: null, region: null };
    const [lon, lat] = uvToLonLat(e.uv.x, e.uv.y);
    const region = regions.length ? findItemAt(regions, lon, lat) : null;
    if (region) return { country: null, region };
    return { country: findItemAt(countries, lon, lat), region: null };
  };

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.buttons !== 0) return; // sem hover enquanto arrasta
    const hit = pick(e);
    const key = hit.region?.id ?? hit.country?.id ?? null;
    if (key !== lastHover.current) {
      lastHover.current = key;
      onHover(hit);
      document.body.style.cursor = key ? 'pointer' : 'grab';
    }
  };

  const handleOut = () => {
    lastHover.current = null;
    onHover({ country: null, region: null });
    document.body.style.cursor = 'default';
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const press = down.current;
    down.current = null;
    if (!isPress(press, { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY })) return;
    const hit = pick(e);
    if (hit.region) onSelectRegion(hit.region);
    else if (hit.country) onSelectCountry(hit.country);
  };

  const selectedOutline = useMemo(
    () =>
      selectedRegion
        ? ({
            type: 'MultiLineString',
            coordinates: polygonRings(
              (lod === 'medium' ? selectedRegion.featureDetailed : selectedRegion.feature).geometry,
            ),
          } as MultiLineString)
        : null,
    [selectedRegion, lod],
  );

  const showCountryHover = hoveredCountry && hoveredCountry.id !== selectedCountry?.id;
  const showRegionHover = hoveredRegion && hoveredRegion.id !== selectedRegion?.id;
  // estado selecionado em alta resolução: a câmera chega bem perto
  const selectedPx = quality.regionPxPerDeg * 6;

  return (
    <group>
      <mesh onPointerMove={handleMove} onPointerOut={handleOut} onClick={handleClick}>
        <sphereGeometry args={[1, quality.sphereSegments, quality.sphereSegments / 2]} />
        <meshStandardMaterial map={texture} roughness={1} metalness={0} />
      </mesh>

      {/* país aberto sem estados: o próprio país em alta resolução */}
      {selectedCountry && regions.length === 0 && (
        <FeaturePatch
          features={[selectedCountry.feature]}
          fill={landColor(t, selectedCountry.colorIndex)}
          bounds={selectedCountry.bounds}
          radius={R.regions}
          pxPerDeg={quality.regionPxPerDeg}
        />
      )}

      {/* estados do país aberto */}
      {selectedCountry && regions.length > 0 && (
        <FeaturePatch
          features={regionLayer.features}
          fill={regionLayer.fills}
          bounds={selectedCountry.bounds}
          radius={R.regions}
          pxPerDeg={quality.regionPxPerDeg}
        />
      )}

      {/* hover: clareia o país ou estado */}
      {showCountryHover && (
        <FeaturePatch
          features={[hoveredCountry.feature]}
          fill={t.hoverFill}
          opacity={t.hoverOpacity}
          bounds={hoveredCountry.bounds}
          radius={R.hover}
        />
      )}
      {showRegionHover && (
        <FeaturePatch
          features={[featureOf(hoveredRegion)]}
          fill={t.hoverFill}
          opacity={t.hoverOpacity}
          bounds={hoveredRegion.bounds}
          radius={R.hover}
          pxPerDeg={quality.regionPxPerDeg}
        />
      )}

      {/* estado selecionado: cor mais saturada e contorno forte */}
      {selectedRegion && (
        <FeaturePatch
          features={[featureOf(selectedRegion)]}
          fill={regionColor(t, selectedRegion.colorIndex)}
          bounds={selectedRegion.bounds}
          radius={R.selected}
          pxPerDeg={selectedPx}
        />
      )}

      {/* grade de meridianos e paralelos, a cada 10° */}
      <GlobePolylines
        lines={GRATICULE}
        color={t.graticule}
        opacity={t.graticuleOpacity}
        width={1}
        radius={1.0036}
      />

      {/* fronteiras vetoriais */}
      {world && (
        <>
          <GlobeLines
            lines={world.borders}
            color={t.ink}
            opacity={t.borderOpacity}
            width={0.8}
            radius={R.borders}
          />
          {/* com os estados abertos, o litoral detalhado vem do contorno dos estados */}
          {!regionLines && (
            <GlobeLines
              lines={world.coast}
              color={t.ink}
              opacity={t.coastOpacity}
              width={0.9}
              radius={R.borders}
            />
          )}
        </>
      )}
      {regionLines && selectedCountry && (
        <>
          <GlobeLines
            lines={regionLines.inner[lod]}
            color={t.regionBorder}
            width={1.4}
            radius={R.outline}
          />
          <GlobeLines
            lines={regionLines.outline[lod]}
            color={t.ink}
            opacity={0.7}
            width={1.6}
            radius={R.outline}
          />
        </>
      )}
      {selectedOutline && (
        <GlobeLines lines={selectedOutline} color={t.ink} width={2.4} radius={R.outline + 0.0005} />
      )}
    </group>
  );
}

/** Anéis de um Polygon/MultiPolygon como linhas. */
function polygonRings(g: GeoJSON.Geometry): GeoJSON.Position[][] {
  if (g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return [];
}
