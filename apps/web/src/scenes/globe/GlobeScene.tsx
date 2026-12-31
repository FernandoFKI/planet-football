import { useEffect, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { OrbitControls, PerformanceMonitor } from '@react-three/drei';
import type { MatchSummaryDTO, StadiumSummaryDTO } from '@pf/shared';
import type { GlobeQuality } from '../../utils/device';
import { CameraRig, PLANET_DISTANCE, type CameraTarget } from './CameraRig';
import { Earth, type EarthProps } from './Earth';
import { globeFrameloop } from './frameloop';
import { LivePins, StadiumPins } from './MapPins';
import { globePalette } from './theme';

interface GlobeSceneProps extends Omit<EarthProps, 'palette'> {
  /** Tema escuro: globo à noite. */
  dark: boolean;
  /** Para onde a câmera deve ir (estádio, estado, país ou nada = planeta). */
  focus: CameraTarget | null;
  stadiums: StadiumSummaryDTO[];
  selectedStadiumId: number | null;
  onSelectStadium: (stadium: StadiumSummaryDTO) => void;
  liveMatches: MatchSummaryDTO[];
  onSelectMatch: (match: MatchSummaryDTO) => void;
  quality: GlobeQuality;
  /** Há um painel cobrindo parte da tela: desloca o centro do globo para a área livre. */
  panelOpen: boolean;
  /** Algo cobre a tela inteira (estádio em tela cheia): para de desenhar. */
  paused?: boolean;
  /** Giro lento do planeta na tela inicial. */
  spin?: boolean;
  reducedMotion?: boolean;
}

/**
 * Com o painel aberto, o ponto em foco não deve ficar escondido atrás dele:
 * no computador o centro vai para a esquerda; no celular, para o terço de cima.
 */
function ViewInset({ panelOpen }: { panelOpen: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { width, height } = useThree((s) => s.size);
  useEffect(() => {
    if (!panelOpen) {
      camera.clearViewOffset();
      return;
    }
    const desktop = width >= 640;
    // painel de 25,5rem + margem à direita; no celular a folha ocupa ~64% da altura
    const x = desktop ? Math.min(214, width * 0.18) : 0;
    const y = desktop ? 0 : height * 0.3;
    camera.setViewOffset(width, height, x, y, width, height);
    return () => camera.clearViewOffset();
  }, [camera, panelOpen, width, height]);
  return null;
}

export function GlobeScene({
  focus,
  stadiums,
  selectedStadiumId,
  onSelectStadium,
  liveMatches,
  onSelectMatch,
  quality,
  panelOpen,
  paused = false,
  dark,
  spin = true,
  reducedMotion = false,
  ...earth
}: GlobeSceneProps) {
  // Resolução adaptativa: se o FPS cai (GPU fraca, tela grande), desenha com
  // menos pixels; se sobra fôlego, volta ao máximo do perfil do aparelho.
  const maxDpr = Math.min(
    quality.dpr[1],
    typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
  );
  const [dpr, setDpr] = useState(maxDpr);
  const frameloop = globeFrameloop({ paused, spin, reducedMotion, focused: !!focus });

  return (
    <Canvas
      flat
      frameloop={frameloop}
      camera={{ position: [PLANET_DISTANCE * 0.5, 0.6, PLANET_DISTANCE * 0.85], fov: 40 }}
      dpr={dpr}
      gl={{ antialias: quality.antialias, alpha: true, powerPreference: 'high-performance' }}
      style={{ background: 'transparent' }}
    >
      {/* luz de mesa: ambiente forte, uma luz lateral suave para dar volume */}
      <ambientLight intensity={2.1} />
      <directionalLight position={[-3, 2.5, 5]} intensity={0.9} />

      <Earth {...earth} palette={globePalette(dark)} quality={quality} />
      <StadiumPins stadiums={stadiums} selectedId={selectedStadiumId} onSelect={onSelectStadium} />
      <LivePins matches={liveMatches} onSelect={onSelectMatch} />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={1.15}
        maxDistance={4.5}
        autoRotateSpeed={0.3}
      />
      {/* o FPS só diz algo desenhando sem parar: sob demanda ele cairia a quase 0 */}
      {frameloop === 'always' && (
        <PerformanceMonitor
          bounds={() => [40, 58]}
          flipflops={3}
          onDecline={() => setDpr((d) => Math.max(quality.dpr[0], +(d * 0.75).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(maxDpr, +(d * 1.15).toFixed(2)))}
        />
      )}
      <CameraRig focus={focus} spin={spin} reducedMotion={reducedMotion} />
      <ViewInset panelOpen={panelOpen} />
    </Canvas>
  );
}

export default GlobeScene;
