import { useMemo } from 'react';
import {
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  SphereGeometry,
  Vector3,
} from 'three';
import { seeded } from './random';
import { ATMOSPHERE, type TimeOfDay } from './timeOfDay';
import { useDisposable } from './useDisposable';

const RADIUS = 160;

/** Cúpula com degradê por cores de vértice (sem shader próprio) e brilho em volta do sol. */
function skyGeometry(time: TimeOfDay) {
  const atm = ATMOSPHERE[time];
  const g = new SphereGeometry(RADIUS, 32, 16);
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const top = new Color(atm.sky.top);
  const horizon = new Color(atm.sky.horizon);
  const ground = new Color(atm.sky.ground);
  const glow = atm.glow ? new Color(atm.glow.color) : null;
  const sun = atm.sun ? new Vector3(...atm.sun.position).normalize() : null;
  const v = new Vector3();
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const y = v.y;
    if (y >= 0) c.copy(horizon).lerp(top, Math.pow(y, 0.55));
    else c.copy(horizon).lerp(ground, Math.min(1, -y * 4));
    if (glow && sun) {
      const k = Math.pow(Math.max(0, v.dot(sun)), 6) * atm.glow!.strength;
      c.lerp(glow, Math.min(1, k));
    }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

function starsGeometry() {
  const rand = seeded(42);
  const pts: number[] = [];
  for (let i = 0; i < 420; i++) {
    const a = rand() * Math.PI * 2;
    const y = 0.12 + rand() * 0.88;
    const r = Math.sqrt(1 - y * y);
    pts.push(Math.cos(a) * r * (RADIUS - 5), y * (RADIUS - 5), Math.sin(a) * r * (RADIUS - 5));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pts, 3));
  return g;
}

/** Céu, estrelas, neblina e as luzes de cada hora do dia. */
export function StadiumSky({
  time,
  shadows,
  span,
}: {
  time: TimeOfDay;
  shadows: boolean;
  /** Meia-largura da área com sombra (o estádio todo). */
  span: number;
}) {
  const atm = ATMOSPHERE[time];
  const sky = useDisposable(() => skyGeometry(time), [time]);
  const stars = useDisposable(starsGeometry, []);
  const fogColor = useMemo(() => new Color(atm.fog.color), [atm.fog.color]);
  return (
    <>
      <fog attach="fog" args={[fogColor, atm.fog.near, atm.fog.far]} />
      <mesh geometry={sky} renderOrder={-1}>
        <meshBasicMaterial vertexColors side={BackSide} fog={false} depthWrite={false} />
      </mesh>
      {atm.stars && (
        <points geometry={stars}>
          <pointsMaterial
            color="#DCE6F2"
            size={1.6}
            sizeAttenuation={false}
            fog={false}
            transparent
            opacity={0.8}
          />
        </points>
      )}
      <hemisphereLight args={[atm.hemi.sky, atm.hemi.ground, atm.hemi.intensity]} />
      <ambientLight intensity={atm.ambient} />
      {atm.sun && (
        <directionalLight
          position={atm.sun.position}
          color={atm.sun.color}
          intensity={atm.sun.intensity}
          castShadow={shadows}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
          shadow-normalBias={0.03}
          shadow-camera-left={-span}
          shadow-camera-right={span}
          shadow-camera-top={span}
          shadow-camera-bottom={-span}
          shadow-camera-near={1}
          shadow-camera-far={90}
        />
      )}
    </>
  );
}
