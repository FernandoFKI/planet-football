import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  InstancedMesh,
  Object3D,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Path,
  Shape,
  SRGBColorSpace,
} from 'three';
import { buildCrowd, ROWS_PER_TIER } from './crowd';
import { PITCH, type StadiumSpec } from './stadiumSpec';

function roundedRect<T extends Shape | Path>(target: T, w: number, h: number, r: number): T {
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  target.moveTo(x + rr, y);
  target.lineTo(x + w - rr, y);
  target.quadraticCurveTo(x + w, y, x + w, y + rr);
  target.lineTo(x + w, y + h - rr);
  target.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  target.lineTo(x + rr, y + h);
  target.quadraticCurveTo(x, y + h, x, y + h - rr);
  target.lineTo(x, y + rr);
  target.quadraticCurveTo(x, y, x + rr, y);
  return target;
}

/** Anel (retângulo arredondado com furo) extrudado para cima. */
function ring(innerW: number, innerH: number, depth: number, radius: number, height: number) {
  const outer = roundedRect(new Shape(), innerW + depth * 2, innerH + depth * 2, radius + depth);
  outer.holes.push(roundedRect(new Path(), innerW, innerH, radius));
  const geo = new ExtrudeGeometry(outer, { depth: height, bevelEnabled: false, curveSegments: 12 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Gramado com faixas e marcações, desenhado num canvas. */
function pitchTexture() {
  const W = 1050;
  const H = 680;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? '#2F8F4E' : '#2A8247';
    g.fillRect((i * W) / 14, 0, W / 14 + 1, H);
  }
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 4;
  const m = 20;
  g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.beginPath();
  g.moveTo(W / 2, m);
  g.lineTo(W / 2, H - m);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, H / 2, 91.5, 0, Math.PI * 2);
  g.stroke();
  for (const side of [0, 1]) {
    const x = side ? W - m : m;
    const dir = side ? -1 : 1;
    g.strokeRect(Math.min(x, x + dir * 165), H / 2 - 201.5, 165, 403); // grande área
    g.strokeRect(Math.min(x, x + dir * 55), H / 2 - 91.5, 55, 183); // pequena área
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Escurece levemente uma cor (degraus alternados). */
function shade(hex: string, amount: number) {
  return '#' + new Color(hex).multiplyScalar(1 - amount).getHexString();
}

export interface StadiumLayout {
  outerW: number;
  outerH: number;
  top: number;
  /** Profundidade total das arquibancadas. */
  total: number;
}

/** Medidas gerais do estádio (usadas também pela câmera do visualizador). */
export function stadiumLayout(spec: StadiumSpec): StadiumLayout {
  const innerW = PITCH.length + PITCH.margin * 2;
  const innerH = PITCH.width + PITCH.margin * 2;
  const total = spec.tiers * spec.tierDepth;
  return {
    outerW: innerW + total * 2,
    outerH: innerH + total * 2,
    top: spec.tierHeight * spec.tiers,
    total,
  };
}

const TOWERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

/** Trave oficial: 7,32 m × 2,44 m (escala 1 = 10 m). */
function Goal({ x }: { x: number }) {
  const w = 0.732;
  const h = 0.244;
  const depth = 0.2 * Math.sign(x);
  const post = 0.012;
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
        <meshStandardMaterial color="#FFFFFF" transparent opacity={0.22} depthWrite={false} />
      </mesh>
    </group>
  );
}

function CornerFlag({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.075, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.15, 6]} />
        <meshStandardMaterial color="#F3F6F7" />
      </mesh>
      <mesh position={[0.025 * Math.sign(-x), 0.13, 0]}>
        <planeGeometry args={[0.05, 0.035]} />
        <meshStandardMaterial color="#F2C230" side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** Torcida: um corpo e uma cabeça por torcedor, em duas malhas instanciadas. */
function Crowd({ spec }: { spec: StadiumSpec }) {
  const fans = useMemo(() => buildCrowd(spec), [spec]);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new Object3D();
    const c = new Color();
    fans.forEach((f, i) => {
      o.position.set(f.x, f.y + 0.032, f.z);
      o.rotation.set(0, f.rot, 0);
      o.updateMatrix();
      bodies.current?.setMatrixAt(i, o.matrix);
      bodies.current?.setColorAt(i, c.set(f.color));
      o.position.y = f.y + 0.074;
      o.updateMatrix();
      heads.current?.setMatrixAt(i, o.matrix);
      heads.current?.setColorAt(i, c.set(f.skin));
    });
    for (const m of [bodies.current, heads.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [fans]);

  return (
    <group>
      <instancedMesh ref={bodies} args={[undefined, undefined, fans.length]} castShadow>
        <boxGeometry args={[0.042, 0.064, 0.034]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, fans.length]}>
        <icosahedronGeometry args={[0.014, 0]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

/** Bancos de reservas cobertos, um de cada lado do meio-campo. */
function Dugouts() {
  const z = PITCH.width / 2 + PITCH.margin * 0.55;
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.1, 0, z]}>
          <mesh position={[0, 0.05, 0]} castShadow>
            <boxGeometry args={[0.9, 0.1, 0.16]} />
            <meshStandardMaterial color="#2B3A44" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.11, -0.01]}>
            <boxGeometry args={[0.92, 0.012, 0.2]} />
            <meshStandardMaterial color="#E6EEF2" transparent opacity={0.55} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Telão atrás de um dos gols, no alto da arquibancada, com a cor do clube na moldura. */
function Scoreboard({ spec, layout }: { spec: StadiumSpec; layout: StadiumLayout }) {
  const x = -(PITCH.length / 2 + PITCH.margin + layout.total * 0.85);
  return (
    <group position={[x, layout.top + 0.55, 0]} rotation={[0, Math.PI / 2, 0]}>
      <mesh castShadow>
        <boxGeometry args={[2.2, 0.75, 0.08]} />
        <meshStandardMaterial color={spec.seat} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[2.0, 0.6]} />
        <meshStandardMaterial color="#0E1A22" emissive="#16323F" emissiveIntensity={0.6} />
      </mesh>
      {[-0.8, 0.8].map((px) => (
        <mesh key={px} position={[px, -0.7, -0.02]}>
          <boxGeometry args={[0.06, 0.7, 0.06]} />
          <meshStandardMaterial color="#9AA7B0" />
        </mesh>
      ))}
    </group>
  );
}

interface GenericStadiumProps {
  spec: StadiumSpec;
  /** Traves, bandeirinhas e sombras: só no visualizador em tela cheia. */
  detailed?: boolean;
  /** Refletores acesos. */
  night?: boolean;
}

export function GenericStadium({ spec, detailed = false, night = false }: GenericStadiumProps) {
  const pitch = useMemo(pitchTexture, []);
  const layout = useMemo(() => stadiumLayout(spec), [spec]);

  const parts = useMemo(() => {
    const innerW = PITCH.length + PITCH.margin * 2;
    const innerH = PITCH.width + PITCH.margin * 2;
    const step = spec.tierDepth / ROWS_PER_TIER;
    const rows: { geo: ExtrudeGeometry; color: string }[] = [];
    const bands: ExtrudeGeometry[] = [];
    for (let i = 0; i < spec.tiers; i++) {
      const base = spec.tierHeight * i;
      const color = i % 2 === 0 ? spec.seat : spec.accent;
      for (let j = 0; j < ROWS_PER_TIER; j++) {
        // cada fileira começa onde a anterior termina e é um pouco mais alta: a "bacia"
        const offset = i * spec.tierDepth + j * step;
        rows.push({
          geo: ring(
            innerW + offset * 2,
            innerH + offset * 2,
            step,
            spec.cornerRadius + offset,
            base + (spec.tierHeight * (j + 1)) / ROWS_PER_TIER,
          ),
          color: j % 2 ? shade(color, 0.08) : color,
        });
      }
      // mureta branca na frente de cada anel
      const front = i * spec.tierDepth;
      // começa um pouco antes do degrau, para as paredes não ficarem no mesmo plano
      bands.push(
        ring(
          innerW + front * 2 - 0.08,
          innerH + front * 2 - 0.08,
          0.07,
          spec.cornerRadius + front - 0.04,
          base + spec.tierHeight / ROWS_PER_TIER + 0.05,
        ),
      );
    }
    const roof = spec.roof
      ? ring(
          innerW + layout.total * 0.6,
          innerH + layout.total * 0.6,
          layout.total * 0.75,
          spec.cornerRadius + layout.total * 0.3,
          0.08,
        )
      : null;
    return { rows, bands, roof };
  }, [spec, layout.total]);

  const towerH = layout.top + 1.6;

  return (
    <group>
      {/* chão */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[layout.outerW, 48]} />
        <meshStandardMaterial color={night ? '#5B6B76' : '#D3DDE3'} roughness={1} />
      </mesh>

      {/* campo */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry
          args={[PITCH.length + PITCH.margin * 1.4, PITCH.width + PITCH.margin * 1.4]}
        />
        <meshStandardMaterial map={pitch} roughness={0.9} />
      </mesh>

      {/* arquibancadas */}
      {parts.rows.map((r, i) => (
        <mesh key={i} geometry={r.geo} castShadow={detailed} receiveShadow={detailed}>
          <meshStandardMaterial color={r.color} roughness={0.8} />
        </mesh>
      ))}
      {parts.bands.map((b, i) => (
        <mesh key={`b${i}`} geometry={b}>
          <meshStandardMaterial color="#F3F6F7" roughness={0.6} />
        </mesh>
      ))}

      {/* cobertura */}
      {parts.roof && (
        <mesh
          geometry={parts.roof}
          position={[0, layout.top + 0.5, 0]}
          castShadow={detailed}
          receiveShadow={detailed}
        >
          <meshStandardMaterial color="#DDE7E2" roughness={0.4} transparent opacity={0.85} />
        </mesh>
      )}

      {detailed && (
        <>
          <Crowd spec={spec} />
          <Dugouts />
          <Scoreboard spec={spec} layout={layout} />
          <Goal x={-PITCH.length / 2} />
          <Goal x={PITCH.length / 2} />
          {TOWERS.map(([sx, sz]) => (
            <CornerFlag
              key={`f${sx}${sz}`}
              x={(sx * PITCH.length) / 2}
              z={(sz * PITCH.width) / 2}
            />
          ))}
        </>
      )}

      {/* refletores */}
      {TOWERS.map(([sx, sz]) => {
        const x = (sx * layout.outerW) / 2.05;
        const z = (sz * layout.outerH) / 2.05;
        return (
          <group key={`${sx}${sz}`}>
            <mesh position={[x, towerH / 2, z]} castShadow={detailed}>
              <cylinderGeometry args={[0.06, 0.09, towerH, 6]} />
              <meshStandardMaterial color="#9AA7B0" />
            </mesh>
            {/* cabeça do refletor virada para o centro do campo */}
            <group position={[x, towerH + 0.1, z]} rotation={[0, Math.atan2(-x, -z), 0]}>
              <mesh>
                <boxGeometry args={[0.62, 0.3, 0.08]} />
                <meshStandardMaterial color="#7D8A93" />
              </mesh>
              <mesh position={[0, 0, 0.045]}>
                <planeGeometry args={[0.54, 0.22]} />
                <meshStandardMaterial
                  color="#FFFFFF"
                  emissive="#FFF2C4"
                  emissiveIntensity={night ? 2.5 : 0.6}
                />
              </mesh>
            </group>
            {night && (
              // decay 0: intensidade constante, previsível nesta escala (1 = 10 m)
              <spotLight
                position={[x, towerH + 0.1, z]}
                angle={0.55}
                penumbra={0.7}
                intensity={1.1}
                decay={0}
                color="#FFF4D6"
              />
            )}
          </group>
        );
      })}
    </group>
  );
}
