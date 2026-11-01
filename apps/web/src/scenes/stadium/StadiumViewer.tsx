import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { Box3, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { StadiumDTO } from '@pf/shared';
import { useDisplay } from '../../app/display';
import { ClubCrest } from '../../components/ClubCrest';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { BackIcon } from '../../components/icons';
import { Segmented } from '../../components/Segmented';
import { formatCapacity, placeLabel } from '../../utils/format';
import { cameraPose, overviewReach, VIEW_LABELS, type CameraView } from './cameraViews';
import { GenericStadium, stadiumLayout, type StadiumLayout } from './GenericStadium';
import { stadiumSpec, type StadiumSpec } from './stadiumSpec';

const VIEWS = Object.keys(VIEW_LABELS) as CameraView[];

/**
 * Leva a câmera até a vista escolhida com suavização. Para assim que o usuário
 * arrasta, para não brigar com a mão dele.
 */
function CameraTween({
  view,
  layout,
  instant,
}: {
  view: CameraView;
  layout: StadiumLayout;
  instant: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const goal = useRef<{ position: Vector3; target: Vector3 } | null>(null);

  useEffect(() => {
    const pose = cameraPose(view, layout, aspect);
    goal.current = { position: new Vector3(...pose.position), target: new Vector3(...pose.target) };
  }, [view, layout, aspect]);

  useEffect(() => {
    if (!controls) return;
    const stop = () => (goal.current = null);
    controls.addEventListener('start', stop);
    return () => controls.removeEventListener('start', stop);
  }, [controls]);

  useFrame((_, dt) => {
    const g = goal.current;
    if (!g || !controls) return;
    const k = instant ? 1 : 1 - Math.exp(-dt * 3.2);
    camera.position.lerp(g.position, k);
    controls.target.lerp(g.target, k);
    controls.update();
    if (
      camera.position.distanceTo(g.position) < 0.01 &&
      controls.target.distanceTo(g.target) < 0.01
    ) {
      goal.current = null;
    }
  });
  return null;
}

/** Modelo próprio do estádio (`model_url`), centralizado e na escala do campo. */
function GltfStadium({ url, layout }: { url: string; layout: StadiumLayout }) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => {
    const copy = scene.clone(true);
    const box = new Box3().setFromObject(copy);
    const size = box.getSize(new Vector3());
    const scale = layout.outerW / Math.max(size.x, size.z, 0.001);
    copy.scale.setScalar(scale);
    const center = box.getCenter(new Vector3()).multiplyScalar(scale);
    copy.position.set(-center.x, -box.min.y * scale, -center.z);
    copy.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    return copy;
  }, [scene, layout.outerW]);
  return <primitive object={model} />;
}

function Lights({
  night,
  shadows,
  layout,
}: {
  night: boolean;
  shadows: boolean;
  layout: StadiumLayout;
}) {
  const span = layout.outerW * 0.65;
  if (night) {
    return (
      <>
        <ambientLight intensity={0.35} color="#9FB4C8" />
        <hemisphereLight args={['#2C4257', '#0E1720', 0.5]} />
      </>
    );
  }
  return (
    <>
      <hemisphereLight args={['#F4F8FB', '#B9C6CE', 1.2]} />
      <directionalLight
        position={[12, 20, 8]}
        intensity={2.1}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-camera-near={1}
        shadow-camera-far={60}
      />
    </>
  );
}

interface StadiumViewerProps {
  stadium: StadiumDTO | null;
  onBack: () => void;
}

/** Estádio em tela cheia: girar, aproximar, trocar de vista e acender os refletores. */
export function StadiumViewer({ stadium, onBack }: StadiumViewerProps) {
  const { quality, reducedMotion } = useDisplay();
  const [view, setView] = useState<CameraView>('overview');
  const [night, setNight] = useState(false);
  const home = stadium?.clubs[0];

  const spec: StadiumSpec | null = useMemo(
    () =>
      stadium
        ? stadiumSpec(stadium.stadiumType, stadium.hasRoof, {
            primary: home?.primaryColor ?? null,
            secondary: home?.secondaryColor ?? null,
          })
        : null,
    [stadium, home?.primaryColor, home?.secondaryColor],
  );
  const layout = useMemo(() => (spec ? stadiumLayout(spec) : null), [spec]);
  const place = stadium ? placeLabel(stadium.cityName, stadium.regionName) : '';
  const capacity = formatCapacity(stadium?.capacity ?? null);

  return (
    <div
      className={`fixed inset-0 z-[110] animate-fade-in transition-colors duration-700 ${
        night
          ? 'bg-[linear-gradient(180deg,#0B1620_0%,#1C2F40_70%,#2A4053_100%)]'
          : 'bg-[linear-gradient(180deg,#C9D9E3_0%,#E8EEF1_65%,#F3F6F7_100%)]'
      }`}
    >
      {spec && layout && (
        <Canvas
          flat
          shadows={quality.shadows}
          dpr={quality.dpr}
          gl={{ antialias: quality.antialias, alpha: true }}
          camera={{
            // começa perto e se afasta até a visão geral: uma entrada curta
            position: cameraPose('overview', layout).position.map((v) => v * 0.55) as [
              number,
              number,
              number,
            ],
            fov: 42,
            near: 0.05,
            far: 200,
          }}
          aria-hidden
        >
          <Lights night={night} shadows={quality.shadows} layout={layout} />
          <Suspense fallback={<GenericStadium spec={spec} detailed night={night} />}>
            {stadium?.modelUrl ? (
              <ErrorBoundary fallback={<GenericStadium spec={spec} detailed night={night} />}>
                <GltfStadium url={stadium.modelUrl} layout={layout} />
              </ErrorBoundary>
            ) : (
              <GenericStadium spec={spec} detailed night={night} />
            )}
          </Suspense>
          <OrbitControls
            makeDefault
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={1.2}
            maxDistance={overviewReach(layout) * 3.2}
            maxPolarAngle={1.5}
          />
          <CameraTween view={view} layout={layout} instant={reducedMotion} />
        </Canvas>
      )}

      {/* interface por cima do 3D */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-7">
        <header className="flex flex-col items-start gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col items-start gap-3">
            <button
              type="button"
              onClick={onBack}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-line bg-card py-1.5 pl-2 pr-3.5 text-[14px] font-medium text-ink shadow-lift transition-colors hover:border-ink/30"
            >
              <BackIcon width={16} height={16} />
              Voltar ao mapa
            </button>
            {stadium && (
              <div
                className={`rounded-2xl px-4 py-3 shadow-lift backdrop-blur transition-colors ${
                  night
                    ? 'border border-white/10 bg-[#223649]/85 text-white'
                    : 'bg-card/85 text-ink'
                }`}
              >
                {place && (
                  <p className={`text-[12.5px] ${night ? 'text-white/65' : 'text-muted'}`}>
                    {place}
                  </p>
                )}
                <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] wdth-semi sm:text-[34px]">
                  {stadium.name}
                </h1>
                <p
                  className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] ${night ? 'text-white/80' : 'text-muted'}`}
                >
                  {home && (
                    <span className="inline-flex items-center gap-1.5">
                      <ClubCrest club={home} size={18} priority />
                      {home.shortName ?? home.name}
                    </span>
                  )}
                  {capacity && <span className="tabular">{capacity}</span>}
                </p>
              </div>
            )}
          </div>
          <Segmented
            label="Iluminação"
            options={[
              { value: 'day', label: 'Dia' },
              { value: 'night', label: 'Noite' },
            ]}
            value={night ? 'night' : 'day'}
            onChange={(v) => setNight(v === 'night')}
            tone={night ? 'dark' : 'light'}
            className="pointer-events-auto"
          />
        </header>

        <footer className="flex flex-col items-center gap-2.5">
          <Segmented
            label="Vista"
            options={VIEWS.map((v) => ({ value: v, label: VIEW_LABELS[v] }))}
            value={view}
            onChange={setView}
            tone={night ? 'dark' : 'light'}
            className="pointer-events-auto"
          />
          <p
            className={`rounded-full px-3 py-1 text-center text-[12.5px] backdrop-blur ${night ? 'bg-[#223649]/70 text-white/70' : 'bg-card/75 text-muted'}`}
          >
            {stadium?.modelUrl
              ? 'Modelo do estádio'
              : 'Modelo ilustrativo, gerado pelo tamanho e pelas cores do clube'}
            <span className="hidden sm:inline">. Arraste para girar, role para aproximar.</span>
          </p>
        </footer>
      </div>
    </div>
  );
}

export default StadiumViewer;
