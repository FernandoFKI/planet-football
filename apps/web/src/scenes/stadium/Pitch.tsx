import { useMemo } from 'react';
import { DoubleSide, Float32BufferAttribute, type BufferGeometry } from 'three';
import { fillGeometry, markingsGeometry, merge, ringStrip } from './geometry';
import { offsetPoint, roundedRectPath, type StadiumLayout, type V2 } from './layout';
import { FIFA, pitchMarkings } from './pitchMarkings';
import { PITCH, shadeHex, type StadiumSpec } from './stadiumSpec';
import { grassTexture } from './textures';
import { useDisposable } from './useDisposable';

/** Largura de cada faixa de corte (m → unidade): 18 faixas ao longo do campo. */
const BAND = { stripes: PITCH.length / 18, checker: PITCH.length / 18, wide: PITCH.length / 12 };

/** UV em unidades do mundo: as faixas começam na linha de fundo e casam com o meio-campo. */
function worldUv(g: BufferGeometry, band: number) {
  const pos = g.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + PITCH.length / 2) / (band * 2);
    uv[i * 2 + 1] = pos.getZ(i) / (band * 2);
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/** Onde ficam os bancos (z da frente, negativo = lado da tribuna principal). */
export function benchLine(layout: StadiumLayout) {
  if (layout.track) return -(PITCH.width / 2 + 0.16);
  return -Math.min(layout.inner.b - 0.2, PITCH.width / 2 + 0.55);
}

/** Trave oficial: 7,32 m × 2,44 m. */
function Goal({ x }: { x: number }) {
  const w = FIFA.goalWidth / 10;
  const h = FIFA.goalHeight / 10;
  const depth = 0.2 * Math.sign(x);
  const post = 0.006;
  return (
    <group position={[x, 0, 0]}>
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[0, h / 2, z]} castShadow>
          <cylinderGeometry args={[post, post, h, 8]} />
          <meshStandardMaterial color="#FFFFFF" />
        </mesh>
      ))}
      <mesh position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[post, post, w + post * 2, 8]} />
        <meshStandardMaterial color="#FFFFFF" />
      </mesh>
      {/* rede */}
      <mesh position={[depth / 2, h / 2, 0]}>
        <boxGeometry args={[Math.abs(depth), h, w]} />
        <meshStandardMaterial
          color="#FFFFFF"
          transparent
          opacity={0.22}
          depthWrite={false}
          side={DoubleSide}
        />
      </mesh>
    </group>
  );
}

function CornerFlag({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.075, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.15, 6]} />
        <meshStandardMaterial color="#F3F6F7" />
      </mesh>
      <mesh position={[0.022 * Math.sign(-x), 0.13, 0]}>
        <planeGeometry args={[0.045, 0.032]} />
        <meshStandardMaterial color="#F2C230" side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Bancos cobertos, mesa do quarto árbitro e túnel com a cobertura sanfonada. */
function Touchline({ spec, layout }: { spec: StadiumSpec; layout: StadiumLayout }) {
  const z = benchLine(layout) - 0.08;
  const standFront = -layout.inner.b;
  const tunnelLen = Math.max(0.25, Math.abs(standFront - z) - 0.05);
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.1, 0, z]}>
          <mesh position={[0, 0.045, -0.02]} castShadow>
            <boxGeometry args={[0.9, 0.09, 0.12]} />
            <meshStandardMaterial color="#2B3A44" roughness={0.6} />
          </mesh>
          {/* cobertura curva de acrílico */}
          <mesh position={[0, 0.06, 0.0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.92, 12, 1, true, 0, Math.PI]} />
            <meshStandardMaterial
              color="#DDE8EE"
              transparent
              opacity={0.45}
              side={DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.03, z]} castShadow>
        <boxGeometry args={[0.16, 0.06, 0.08]} />
        <meshStandardMaterial color="#E7ECEE" />
      </mesh>
      {/* túnel: sai da frente da tribuna principal até perto dos bancos */}
      <group position={[0, 0, standFront + tunnelLen / 2]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.0, 0]}>
          <cylinderGeometry args={[0.13, 0.13, tunnelLen, 14, 1, true, Math.PI / 2, Math.PI]} />
          <meshStandardMaterial
            color={spec.colors.accent === '#FFFFFF' ? spec.colors.seat : spec.colors.accent}
            roughness={0.5}
            side={DoubleSide}
          />
        </mesh>
        <mesh position={[0, 0.06, tunnelLen / 2 - 0.004]}>
          <planeGeometry args={[0.2, 0.12]} />
          <meshStandardMaterial color="#10171C" />
        </mesh>
      </group>
    </group>
  );
}

export function Pitch({
  spec,
  layout,
  detailed,
}: {
  spec: StadiumSpec;
  layout: StadiumLayout;
  detailed: boolean;
}) {
  const band = BAND[spec.mowing];
  const res = useDisposable(() => {
    const grass = grassTexture(spec.mowing);
    // grama até a frente das arquibancadas (ou até a pista)
    let outline: V2[];
    let track: { surface: BufferGeometry; lines: BufferGeometry; apron: BufferGeometry } | null =
      null;
    if (layout.track) {
      const t = layout.track;
      const inner = roundedRectPath(t.straight / 2 + t.radius, t.radius, t.radius);
      const outerD = t.lanes * t.lane;
      const outerPts = inner.pts.map((_, i) => offsetPoint(inner, i, outerD + 0.06));
      outline = inner.pts;
      const surface = fillGeometry(outerPts, [inner.pts]);
      const lanes: BufferGeometry[] = [];
      for (let k = 0; k <= t.lanes; k++) lanes.push(ringStrip(inner, k * t.lane, 0.006));
      const apronIn = inner.pts.map((_, i) => offsetPoint(inner, i, outerD + 0.06));
      const bowl = layout.sections[0].path;
      const apronOut = bowl.pts.map((_, i) => offsetPoint(bowl, i, 0.05));
      track = { surface, lines: merge(lanes), apron: fillGeometry(apronOut, [apronIn]) };
    } else if (layout.sections.length === 1 && layout.sections[0].path.closed) {
      const p = layout.sections[0].path;
      outline = p.pts.map((_, i) => offsetPoint(p, i, 0.05));
    } else {
      outline = roundedRectPath(layout.inner.a + 0.3, layout.inner.b + 0.3, 0.5).pts;
    }
    const lawn = worldUv(fillGeometry(outline), band);
    const bz = benchLine(layout) * 10;
    const lines = markingsGeometry(
      pitchMarkings({ z: bz, x: [-11, 11], halfWidth: 4.5 }),
      FIFA.line,
    );
    return { grass, lawn, lines, track };
  }, [spec.mowing, layout, band]);

  const tex = useMemo(() => {
    const t = res.grass;
    t.repeat.set(1, 1);
    return t;
  }, [res.grass]);

  return (
    <group>
      <mesh geometry={res.lawn} position={[0, 0.002, 0]} receiveShadow>
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      {res.track && (
        <>
          <mesh geometry={res.track.surface} position={[0, 0.003, 0]} receiveShadow>
            <meshStandardMaterial color="#B4553F" roughness={0.9} />
          </mesh>
          <mesh geometry={res.track.lines} position={[0, 0.005, 0]}>
            <meshStandardMaterial
              color="#F3F1EA"
              roughness={0.8}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
          <mesh geometry={res.track.apron} position={[0, 0.002, 0]} receiveShadow>
            <meshStandardMaterial color={shadeHex('#4F8A55', 0.1)} roughness={0.95} />
          </mesh>
        </>
      )}
      <mesh geometry={res.lines} position={[0, 0.006, 0]} receiveShadow>
        <meshStandardMaterial
          color="#F4F7F4"
          roughness={0.8}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </mesh>
      {detailed && (
        <>
          <Goal x={-PITCH.length / 2} />
          <Goal x={PITCH.length / 2} />
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz]) => (
            <CornerFlag key={`${sx}${sz}`} x={(sx * PITCH.length) / 2} z={(sz * PITCH.width) / 2} />
          ))}
          <Touchline spec={spec} layout={layout} />
        </>
      )}
    </group>
  );
}
