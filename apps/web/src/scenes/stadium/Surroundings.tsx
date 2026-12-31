import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Float32BufferAttribute, InstancedMesh, Object3D, type BufferGeometry } from 'three';
import { carGeometry, fillGeometry, treeGeometry } from './geometry';
import { roundedRectPath, type StadiumLayout } from './layout';
import { pavingTexture, parkingTexture, roadTexture } from './textures';
import { useDisposable } from './useDisposable';

const CAR_COLORS = ['#E8ECEE', '#2A2F35', '#8C969E', '#A3302B', '#2F5A8A', '#C9B98F'];

function planarUv(g: BufferGeometry, scale: number) {
  const pos = g.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / scale;
    uv[i * 2 + 1] = pos.getZ(i) / scale;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

/**
 * Entorno simples: chão, esplanada, ruas, estacionamento com carros e árvores
 * low-poly instanciadas. Na miniatura, só chão, esplanada, ruas e menos árvores.
 */
export function Surroundings({
  layout,
  detailed,
  night,
}: {
  layout: StadiumLayout;
  detailed: boolean;
  night: boolean;
}) {
  const s = layout.surroundings;
  const res = useDisposable(() => {
    const plazaPath = roundedRectPath(s.plaza.a, s.plaza.b, s.plaza.r);
    const plaza = planarUv(fillGeometry(plazaPath.pts), 1.6);
    const paving = pavingTexture(false);
    const road = roadTexture();
    road.repeat.set(1, 30);
    const parking = parkingTexture();
    if (s.parking) parking.repeat.set(s.parking.w / 1.5, s.parking.d / 0.27);
    return {
      plaza,
      paving,
      road,
      parking,
      trees: [treeGeometry(0), treeGeometry(1)],
      car: carGeometry(),
    };
  }, [layout]);

  const trees = useMemo(() => {
    const list = detailed ? s.trees : s.trees.slice(0, 36);
    return [list.filter((t) => t.kind === 0), list.filter((t) => t.kind === 1)];
  }, [s.trees, detailed]);
  const treeRefs = useRef<(InstancedMesh | null)[]>([]);
  const carRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new Object3D();
    const c = new Color();
    trees.forEach((list, k) => {
      const m = treeRefs.current[k];
      if (!m) return;
      list.forEach((t, i) => {
        o.position.set(t.x, 0, t.z);
        o.rotation.set(0, t.x * 7.1 + t.z, 0);
        o.scale.setScalar(t.s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        // variação de verde por árvore
        m.setColorAt(i, c.setScalar(0.82 + ((((t.x * 13.7 + t.z * 3.1) % 1) + 1) % 1) * 0.22));
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    });
    const cm = carRef.current;
    if (cm) {
      o.scale.setScalar(1);
      s.cars.forEach((car, i) => {
        o.position.set(car.x, 0, car.z);
        o.rotation.set(0, car.rot, 0);
        o.updateMatrix();
        cm.setMatrixAt(i, o.matrix);
        cm.setColorAt(i, c.set(CAR_COLORS[car.color]));
      });
      cm.instanceMatrix.needsUpdate = true;
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
      cm.computeBoundingSphere();
    }
  }, [trees, s.cars]);

  return (
    <group>
      {/* chão até o horizonte (a neblina esconde a borda) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[150, 48]} />
        <meshStandardMaterial color={night ? '#56634F' : '#93A884'} roughness={1} />
      </mesh>
      <mesh geometry={res.plaza} position={[0, -0.006, 0]} receiveShadow>
        <meshStandardMaterial map={res.paving} roughness={0.95} />
      </mesh>
      {s.streets.map((st, i) => (
        <mesh
          key={i}
          position={[st.x, -0.01, st.z]}
          rotation={[-Math.PI / 2, 0, st.along === 'x' ? Math.PI / 2 : 0]}
          receiveShadow
        >
          <planeGeometry args={[st.width, st.length]} />
          <meshStandardMaterial map={res.road} roughness={0.9} />
        </mesh>
      ))}
      {s.parking && (
        <mesh
          position={[s.parking.x, -0.008, s.parking.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[s.parking.w, s.parking.d]} />
          <meshStandardMaterial map={res.parking} roughness={0.9} />
        </mesh>
      )}
      {trees.map((list, k) =>
        list.length ? (
          <instancedMesh
            key={k}
            ref={(m) => {
              treeRefs.current[k] = m;
            }}
            args={[res.trees[k], undefined, list.length]}
            castShadow={detailed}
            frustumCulled={false}
          >
            <meshStandardMaterial vertexColors roughness={0.9} flatShading />
          </instancedMesh>
        ) : null,
      )}
      {detailed && s.cars.length > 0 && (
        <instancedMesh
          ref={carRef}
          args={[res.car, undefined, s.cars.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial vertexColors roughness={0.4} metalness={0.2} />
        </instancedMesh>
      )}
    </group>
  );
}
