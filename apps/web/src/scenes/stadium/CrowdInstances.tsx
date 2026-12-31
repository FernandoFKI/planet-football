import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, InstancedMesh, Object3D, OctahedronGeometry } from 'three';
import { buildCrowd } from './crowd';
import { seatGeometry } from './geometry';
import type { StadiumLayout } from './layout';
import type { StadiumSpec } from './stadiumSpec';
import { useDisposable } from './useDisposable';

/**
 * Cadeiras vazias e torcedores (corpo e cabeça) em três malhas instanciadas:
 * dezenas de milhares de peças em três chamadas de desenho.
 */
export function Crowd({
  spec,
  layout,
  lite,
}: {
  spec: StadiumSpec;
  layout: StadiumLayout;
  /** Celular modesto: menos lugares, sem cabeças e cadeira de uma caixa só (~45% dos triângulos). */
  lite: boolean;
}) {
  const spacing = lite ? 0.115 : 0.075;
  const crowd = useMemo(() => buildCrowd(spec, layout, { spacing }), [spec, layout, spacing]);
  const geos = useDisposable(
    () => ({
      seat: lite ? new BoxGeometry(0.046, 0.05, 0.04).translate(0, 0.025, 0) : seatGeometry(),
      head: new OctahedronGeometry(0.0145, 0),
    }),
    [lite],
  );
  const seats = useRef<InstancedMesh>(null);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const o = new Object3D();
    const c = new Color();
    crowd.empty.forEach((s, i) => {
      o.position.set(s.x, s.y, s.z);
      o.rotation.set(0, s.rot, 0);
      o.updateMatrix();
      seats.current?.setMatrixAt(i, o.matrix);
      seats.current?.setColorAt(i, c.set(s.color));
    });
    crowd.fans.forEach((f, i) => {
      o.position.set(f.x, f.y + 0.032, f.z);
      o.rotation.set(0, f.rot, 0);
      o.updateMatrix();
      bodies.current?.setMatrixAt(i, o.matrix);
      bodies.current?.setColorAt(i, c.set(f.color));
      o.position.y = f.y + 0.076;
      o.updateMatrix();
      heads.current?.setMatrixAt(i, o.matrix);
      heads.current?.setColorAt(i, c.set(f.skin));
    });
    for (const m of [seats.current, bodies.current, heads.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [crowd]);

  return (
    <group>
      {crowd.empty.length > 0 && (
        <instancedMesh ref={seats} args={[geos.seat, undefined, crowd.empty.length]}>
          <meshStandardMaterial roughness={0.6} />
        </instancedMesh>
      )}
      <instancedMesh ref={bodies} args={[undefined, undefined, crowd.fans.length]}>
        <boxGeometry args={[0.042, 0.064, 0.034]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      {!lite && (
        <instancedMesh ref={heads} args={[geos.head, undefined, crowd.fans.length]}>
          <meshStandardMaterial roughness={0.8} />
        </instancedMesh>
      )}
    </group>
  );
}
