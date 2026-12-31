import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, InstancedMesh, Object3D, type BufferGeometry } from 'three';
import { Crowd } from './CrowdInstances';
import { Floodlights, Screens } from './Floodlights';
import { merge, roofTruss, sweep, type SweepEdge } from './geometry';
import {
  sampleAlong,
  stadiumLayout,
  tierProfile,
  type EdgeKind,
  type RoofGeom,
  type StadiumLayout,
} from './layout';
import { Pitch } from './Pitch';
import { luminance, shadeHex, type StadiumSpec } from './stadiumSpec';
import { Surroundings } from './Surroundings';
import { brickTexture, concreteTexture, panelTexture, roofTexture } from './textures';
import type { TimeOfDay } from './timeOfDay';
import { useDisposable } from './useDisposable';

export { stadiumLayout, type StadiumLayout };

const col = (hex: string) => new Color(hex);

/** Todas as arquibancadas numa malha só, com cores de vértice. */
function standsGeometry(spec: StadiumSpec, layout: StadiumLayout, detailed: boolean) {
  const { colors } = spec;
  const parts: BufferGeometry[] = [];
  const concrete = shadeHex(colors.structure, 0.08);
  for (const sec of layout.sections) {
    sec.tiers.forEach((t, ti) => {
      const seatColor = ti % 2 === 0 ? colors.seat : colors.accent;
      const byKind: Record<EdgeKind, Color> = {
        // com as cadeiras por cima, o degrau fica mais escuro para dar profundidade
        tread: col(shadeHex(seatColor, detailed ? 0.3 : 0.04)),
        riser: col(shadeHex(concrete, detailed ? 0.12 : 0.18)),
        fascia: col(
          ti === 0 ? '#E7ECEE' : colors.accent === '#FFFFFF' ? colors.seat : colors.accent,
        ),
        back: col(colors.facade),
        under: col(shadeHex(concrete, 0.3)),
      };
      const edges: SweepEdge[] = tierProfile(t).map((e) => ({
        a: e.a,
        b: e.b,
        color: byKind[e.kind],
      }));
      parts.push(sweep(sec.path, edges, { caps: col(concrete) }));
    });
  }
  return merge(parts);
}

function roofEdges(r: RoofGeom, colors: StadiumSpec['colors']): SweepEdge[] {
  const top = col(colors.roof);
  const under = col(shadeHex(colors.roof, 0.22));
  const edge = col(shadeHex(colors.structure, 0.35));
  if (r.kind === 'gable') {
    const mid = (r.dOut + r.dIn) / 2;
    const ridge = r.hOut + 0.32;
    return [
      { a: [r.dOut, r.hOut], b: [mid, ridge], color: top },
      { a: [mid, ridge], b: [r.dIn, r.hOut], color: top },
      { a: [r.dIn, r.hOut], b: [r.dIn, r.hOut - 0.05], color: edge },
      { a: [r.dIn, r.hOut - 0.05], b: [r.dOut, r.hOut - 0.05], color: under },
      { a: [r.dOut, r.hOut - 0.05], b: [r.dOut, r.hOut], color: edge },
    ];
  }
  return [
    { a: [r.dOut, r.hOut], b: [r.dIn, r.hIn], color: top },
    { a: [r.dIn, r.hIn], b: [r.dIn, r.hIn - 0.13], color: edge },
    { a: [r.dIn, r.hIn - 0.13], b: [r.dOut, r.hOut - 0.06], color: under },
    { a: [r.dOut, r.hOut - 0.06], b: [r.dOut, r.hOut], color: edge },
  ];
}

/** Coberturas (anel, balanço ou duas águas), treliças e colunas. */
function Roofs({
  spec,
  layout,
  detailed,
}: {
  spec: StadiumSpec;
  layout: StadiumLayout;
  detailed: boolean;
}) {
  const parts = useDisposable(() => {
    const roofs = layout.sections.filter((s) => s.roof).map((s) => s.roof!);
    if (!roofs.length) return null;
    const skin = merge(
      roofs.map((r) =>
        sweep(r.path, roofEdges(r, spec.colors), {
          caps: col(r.kind === 'gable' ? spec.colors.seat : spec.colors.roof),
          // uma costura/nervura a cada treliça (9 m)
          uv: { u: 0.9, v: Math.abs(r.dOut - r.dIn) },
        }),
      ),
    );
    const map = roofTexture(
      spec.roof === 'ring' && luminance(spec.colors.roof) > 0.7 ? 'membrane' : 'metal',
    );
    // treliças: uma a cada 9 m, perpendiculares à borda
    const trusses = roofs
      .filter((r) => r.kind !== 'gable')
      .map((r) => ({
        geo: roofTruss(r.dIn + 0.02, r.hIn - 0.12, r.dOut, r.hOut - 0.05),
        at: sampleAlong(r.path, 0, 0.9),
      }));
    // colunas: atrás das tribunas em balanço, na frente das de duas águas
    const columns: { x: number; z: number; h: number }[] = [];
    for (const r of roofs) {
      if (r.kind === 'ring') continue;
      const d = r.kind === 'gable' ? r.dIn + 0.08 : r.dOut + 0.02;
      for (const p of sampleAlong(r.path, d, r.kind === 'gable' ? 1.05 : 1.4)) {
        columns.push({ x: p.x, z: p.z, h: r.hOut });
      }
    }
    return { skin, trusses, columns, map };
  }, [spec, layout]);

  const trussRefs = useRef<(InstancedMesh | null)[]>([]);
  const colRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!parts) return;
    const o = new Object3D();
    parts.trusses.forEach((t, k) => {
      const mesh = trussRefs.current[k];
      if (!mesh) return;
      t.at.forEach((p, i) => {
        o.position.set(p.x, 0, p.z);
        // x local = para fora (normal do contorno)
        o.rotation.set(0, Math.atan2(-p.nz, p.nx), 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
    if (colRef.current) {
      parts.columns.forEach((c, i) => {
        o.position.set(c.x, c.h / 2, c.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(1, c.h, 1);
        o.updateMatrix();
        colRef.current!.setMatrixAt(i, o.matrix);
      });
      o.scale.set(1, 1, 1);
      colRef.current.instanceMatrix.needsUpdate = true;
      colRef.current.computeBoundingSphere();
    }
  }, [parts]);

  if (!parts) return null;
  // treliça clara sob membrana branca; aço cinza sob telha
  const steel = luminance(spec.colors.roof) > 0.7 ? '#DCE1E3' : '#8E989F';
  return (
    <group>
      <mesh geometry={parts.skin} castShadow={detailed} receiveShadow={detailed}>
        <meshStandardMaterial
          vertexColors
          map={parts.map}
          roughness={0.55}
          metalness={0.05}
          side={DoubleSide}
        />
      </mesh>
      {parts.trusses.map((t, k) => (
        <instancedMesh
          key={k}
          ref={(m) => {
            trussRefs.current[k] = m;
          }}
          args={[t.geo, undefined, t.at.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial color={steel} roughness={0.5} metalness={0.3} />
        </instancedMesh>
      ))}
      {parts.columns.length > 0 && (
        <instancedMesh
          ref={colRef}
          args={[undefined, undefined, parts.columns.length]}
          frustumCulled={false}
        >
          <cylinderGeometry args={[0.022, 0.026, 1, 6]} />
          <meshStandardMaterial color={shadeHex(spec.colors.structure, 0.25)} roughness={0.6} />
        </instancedMesh>
      )}
    </group>
  );
}

/** Fachada: painéis (arena), concreto com pilares (clássico), tijolo (inglês) ou pintada. */
function Facade({
  spec,
  layout,
  detailed,
  night,
}: {
  spec: StadiumSpec;
  layout: StadiumLayout;
  detailed: boolean;
  night: boolean;
}) {
  const { colors } = spec;
  const res = useDisposable(() => {
    const map =
      spec.facade === 'panels'
        ? panelTexture(colors.facade, colors.accent)
        : spec.facade === 'brick'
          ? brickTexture()
          : concreteTexture(
              spec.facade === 'plain' ? colors.structure : shadeHex(colors.structure, 0.04),
              colors.seat,
            );
    const walls = merge(
      layout.facades.map((f) => {
        const h = f.height;
        const bulge = spec.facade === 'panels' ? 0.12 : 0;
        const profile: SweepEdge[] =
          bulge > 0
            ? [
                { a: [f.d, 0], b: [f.d + bulge, h * 0.55], color: null },
                { a: [f.d + bulge, h * 0.55], b: [f.d + 0.04, h], color: null },
              ]
            : [{ a: [f.d, 0], b: [f.d, h], color: null }];
        const uScale = spec.facade === 'brick' ? 1.3 : spec.facade === 'panels' ? 1.7 : 1.3;
        return sweep(f.path, profile, {
          closedProfile: false,
          uv: { u: uScale, v: spec.facade === 'brick' ? 0.65 : h },
        });
      }),
    );
    return { map, walls };
  }, [spec, layout]);

  const pillarRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = pillarRef.current;
    if (!m) return;
    const o = new Object3D();
    layout.pillars.forEach((p, i) => {
      o.position.set(p.x, p.h / 2, p.z);
      o.rotation.set(0, p.rot, 0);
      o.scale.set(1, p.h, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [layout]);

  return (
    <group>
      <mesh geometry={res.walls} castShadow={detailed} receiveShadow={detailed}>
        <meshStandardMaterial
          map={res.map}
          roughness={spec.facade === 'panels' ? 0.45 : 0.85}
          metalness={spec.facade === 'panels' ? 0.15 : 0}
          side={DoubleSide}
          // à noite a fachada recebe um pouco de luz de baixo, para não sumir no escuro
          emissive="#FFE6BF"
          emissiveMap={res.map}
          emissiveIntensity={night ? 0.16 : 0}
        />
      </mesh>
      {layout.pillars.length > 0 && (
        <instancedMesh
          ref={pillarRef}
          args={[undefined, undefined, layout.pillars.length]}
          castShadow={detailed}
          frustumCulled={false}
        >
          {/* pilar mais largo para fora: a cara dos estádios de concreto dos anos 50 a 70 */}
          <boxGeometry args={[0.07, 1, 0.16]} />
          <meshStandardMaterial color={shadeHex(colors.structure, -0.12)} roughness={0.85} />
        </instancedMesh>
      )}
    </group>
  );
}

function Stands({
  spec,
  layout,
  detailed,
}: {
  spec: StadiumSpec;
  layout: StadiumLayout;
  detailed: boolean;
}) {
  const geo = useDisposable(() => standsGeometry(spec, layout, detailed), [spec, layout, detailed]);
  return (
    <mesh geometry={geo} castShadow={detailed} receiveShadow={detailed}>
      <meshStandardMaterial vertexColors roughness={0.85} />
    </mesh>
  );
}

interface GenericStadiumProps {
  spec: StadiumSpec;
  /** Tela cheia: cadeiras, torcida, traves, bancos, carros e sombras. Sem isso, a miniatura leve. */
  detailed?: boolean;
  time?: TimeOfDay;
  /** Perfil do aparelho: no `low`, menos cadeiras e torcedores. */
  tier?: 'high' | 'low';
}

/**
 * Estádio procedural por família (arena, clássico, inglês, pista, interior),
 * com a forma aproximada dos estádios conhecidos (presets.ts).
 */
export function GenericStadium({
  spec,
  detailed = false,
  time = 'day',
  tier = 'high',
}: GenericStadiumProps) {
  const layout = useMemo(() => stadiumLayout(spec), [spec]);
  return (
    <group>
      <Surroundings layout={layout} detailed={detailed} night={time === 'night'} />
      <Pitch spec={spec} layout={layout} detailed={detailed} />
      <Stands spec={spec} layout={layout} detailed={detailed} />
      <Facade spec={spec} layout={layout} detailed={detailed} night={time === 'night'} />
      <Roofs spec={spec} layout={layout} detailed={detailed} />
      <Floodlights layout={layout} time={time} detailed={detailed} />
      <Screens spec={spec} layout={layout} />
      {detailed && <Crowd spec={spec} layout={layout} lite={tier === 'low'} />}
    </group>
  );
}
