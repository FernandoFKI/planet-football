import { useMemo } from 'react';
import { AdditiveBlending, Color, Euler } from 'three';
import { latticeTower, merge, sweep } from './geometry';
import { sampleAlong, type LightHead, type StadiumLayout } from './layout';
import type { StadiumSpec } from './stadiumSpec';
import { glowTexture, lampTexture, screenTexture } from './textures';
import { ATMOSPHERE, type TimeOfDay } from './timeOfDay';
import { useDisposable } from './useDisposable';

const LAMP = '#FFF2C4';

function headRotation(h: LightHead) {
  const [x, y, z] = h.pos;
  const [ax, ay, az] = h.aim;
  const yaw = Math.atan2(ax - x, az - z);
  const tilt = Math.atan2(y - ay, Math.hypot(ax - x, az - z)) * 0.8;
  return new Euler(tilt, yaw, 0, 'YXZ');
}

/**
 * Torres, postes, anel de refletores na cobertura e faixas no telhado. À noite
 * (e no fim de tarde, mais fraco) acendem: painel emissivo, brilho aditivo e
 * até quatro spotLights de verdade.
 */
export function Floodlights({
  layout,
  time,
  detailed,
}: {
  layout: StadiumLayout;
  time: TimeOfDay;
  detailed: boolean;
}) {
  const on = ATMOSPHERE[time].floodlights;
  const res = useDisposable(() => {
    const lattice = layout.masts.some((m) => m.lattice)
      ? latticeTower(layout.masts.find((m) => m.lattice)!.height)
      : null;
    const strips = layout.strips.length
      ? merge(
          layout.strips.map((s) =>
            sweep(
              s.path,
              [
                { a: [s.d - 0.035, s.h], b: [s.d + 0.035, s.h], color: null },
                { a: [s.d + 0.035, s.h], b: [s.d + 0.035, s.h - 0.04], color: null },
                { a: [s.d + 0.035, s.h - 0.04], b: [s.d - 0.035, s.h - 0.04], color: null },
                { a: [s.d - 0.035, s.h - 0.04], b: [s.d - 0.035, s.h], color: null },
              ],
              {},
            ),
          ),
        )
      : null;
    return { lattice, strips, lamp: lampTexture(), glow: glowTexture() };
  }, [layout]);

  const stripGlow = useMemo(
    () =>
      layout.strips.flatMap((s) =>
        sampleAlong(s.path, s.d, 1.7).map((p): [number, number, number] => [p.x, s.h - 0.06, p.z]),
      ),
    [layout],
  );
  const emissive = 0.12 + on * 2.6;

  return (
    <group>
      {layout.masts.map((m, i) =>
        m.lattice && res.lattice ? (
          <mesh key={i} geometry={res.lattice} position={m.base} castShadow={detailed}>
            <meshStandardMaterial color="#8F9AA2" roughness={0.6} metalness={0.3} />
          </mesh>
        ) : (
          <mesh
            key={i}
            position={[m.base[0], m.base[1] + m.height / 2, m.base[2]]}
            castShadow={detailed}
          >
            <cylinderGeometry args={[0.022, 0.035, m.height, 6]} />
            <meshStandardMaterial color="#8F9AA2" roughness={0.6} metalness={0.3} />
          </mesh>
        ),
      )}
      {layout.heads.map((h, i) => (
        <group key={i} position={h.pos} rotation={headRotation(h)}>
          <mesh>
            <boxGeometry args={[h.size, h.size * 0.42, 0.05]} />
            <meshStandardMaterial color="#5F6B73" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.027]}>
            <planeGeometry args={[h.size * 0.92, h.size * 0.36]} />
            <meshStandardMaterial
              color="#D9DDE0"
              emissive={LAMP}
              emissiveMap={res.lamp}
              emissiveIntensity={emissive}
              toneMapped={false}
            />
          </mesh>
          {on > 0 && (
            <sprite position={[0, 0, 0.12]} scale={[h.size * 2.6, h.size * 2.6, 1]}>
              <spriteMaterial
                map={res.glow}
                blending={AdditiveBlending}
                depthWrite={false}
                transparent
                opacity={0.75 * on}
              />
            </sprite>
          )}
        </group>
      ))}
      {res.strips && (
        <mesh geometry={res.strips}>
          <meshStandardMaterial
            color="#B8C0C5"
            emissive={LAMP}
            emissiveIntensity={emissive * 0.8}
            toneMapped={false}
          />
        </mesh>
      )}
      {on > 0 &&
        stripGlow.map((p, i) => (
          <sprite key={i} position={p} scale={[1.1, 1.1, 1]}>
            <spriteMaterial
              map={res.glow}
              blending={AdditiveBlending}
              depthWrite={false}
              transparent
              opacity={0.5 * on}
            />
          </sprite>
        ))}
      {on > 0 &&
        layout.spots.map((p, i) => (
          // decay 0: intensidade constante, previsível nesta escala (1 = 10 m)
          <spotLight
            key={i}
            position={p}
            angle={0.8}
            penumbra={0.6}
            intensity={2.1 * on}
            decay={0}
            color="#FFF4D6"
          />
        ))}
    </group>
  );
}

/** Telões e placar: moldura escura e tela nas cores do clube (sem texto nem marca). */
export function Screens({ spec, layout }: { spec: StadiumSpec; layout: StadiumLayout }) {
  const tex = useDisposable(
    () => screenTexture(spec.colors.seat, spec.colors.accent),
    [spec.colors.seat, spec.colors.accent],
  );
  const frame = useMemo(() => new Color('#1D252B'), []);
  return (
    <group>
      {layout.screens.map((s, i) => (
        <group key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <mesh castShadow>
            <boxGeometry args={[s.w + 0.08, s.h + 0.08, 0.06]} />
            <meshStandardMaterial color={frame} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.032]}>
            <planeGeometry args={[s.w, s.h]} />
            <meshStandardMaterial
              color="#0B1116"
              emissive="#FFFFFF"
              emissiveMap={tex}
              emissiveIntensity={0.95}
              toneMapped={false}
            />
          </mesh>
          {s.legs > 0 &&
            [-s.w * 0.35, s.w * 0.35].map((x) => (
              <mesh key={x} position={[x, -(s.h / 2 + s.legs / 2), -0.01]}>
                <boxGeometry args={[0.05, s.legs, 0.05]} />
                <meshStandardMaterial color="#6E7A82" />
              </mesh>
            ))}
          {s.legs === 0 &&
            [-s.w * 0.4, s.w * 0.4].map((x) => (
              // cabos até a cobertura
              <mesh key={x} position={[x, s.h / 2 + 0.25, 0]}>
                <boxGeometry args={[0.01, 0.5, 0.01]} />
                <meshStandardMaterial color="#4A545B" />
              </mesh>
            ))}
        </group>
      ))}
    </group>
  );
}
