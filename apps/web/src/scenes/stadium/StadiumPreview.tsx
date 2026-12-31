import { Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { StadiumDTO } from '@pf/shared';
import { useDisplay } from '../../app/display';
import { ExpandIcon } from '../../components/icons';
import { overviewReach } from './cameraViews';
import { GenericStadium } from './GenericStadium';
import { stadiumLayout } from './layout';
import { specForStadium } from './stadiumSpec';

/** Miniatura 3D girando devagar, nas cores do clube da casa. Arraste para olhar em volta. */
export function StadiumPreview({ stadium, expandTo }: { stadium: StadiumDTO; expandTo?: string }) {
  const { reducedMotion } = useDisplay();
  const [spinning, setSpinning] = useState(!reducedMotion);
  const spec = useMemo(() => specForStadium(stadium), [stadium]);
  const reach = useMemo(() => overviewReach(stadiumLayout(spec)) * 0.92, [spec]);

  return (
    <div className="relative -mx-5 mb-5 h-52 overflow-hidden bg-[linear-gradient(180deg,#DCE6EC_0%,#F3F6F7_70%)] sm:-mx-6">
      {/* só o desenho é a "imagem"; o botão de tela cheia fica fora dela */}
      <div
        className="absolute inset-0"
        role="img"
        aria-label={`Modelo 3D ilustrativo de ${stadium.name}`}
      >
        <Canvas
          flat
          // parado, só desenha quando a pessoa arrasta: sem gastar bateria à toa
          frameloop={spinning ? 'always' : 'demand'}
          camera={{ position: [reach * 0.75, reach * 0.62, reach * 0.9], fov: 40, far: 200 }}
          dpr={[1, 1.75]}
        >
          <fog attach="fog" args={['#E3EBEF', reach * 1.6, reach * 4]} />
          <hemisphereLight args={['#F1F6F9', '#93A884', 1.15]} />
          <directionalLight position={[8, 14, 6]} intensity={1.7} />
          <Suspense fallback={null}>
            <GenericStadium spec={spec} />
          </Suspense>
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate={spinning}
            autoRotateSpeed={0.8}
            minPolarAngle={0.35}
            maxPolarAngle={1.25}
          />
        </Canvas>
      </div>
      <span className="pointer-events-none absolute bottom-2 left-3 rounded bg-card/80 px-1.5 py-0.5 text-[11.5px] text-muted">
        Modelo ilustrativo, arraste para girar
      </span>
      <button
        type="button"
        onClick={() => setSpinning((v) => !v)}
        aria-pressed={!spinning}
        className="absolute right-3 top-2.5 rounded-lg bg-card/90 px-2.5 py-1 text-[12.5px] font-medium text-ink shadow-sm hover:bg-card"
      >
        {spinning ? 'Pausar' : 'Girar'}
      </button>
      {expandTo && (
        <Link
          to={expandTo}
          className="absolute bottom-2 right-3 inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 text-[13px] font-medium text-ink shadow-lift transition-colors hover:text-pin"
        >
          <ExpandIcon width={15} height={15} />
          Tela cheia
        </Link>
      )}
    </div>
  );
}

export default StadiumPreview;
