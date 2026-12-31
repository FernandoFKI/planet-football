import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { GeoItem } from '../../features/explore/geoItems';
import { latLonToVector3 } from '../../utils/geo';

export const PLANET_DISTANCE = 3.2;
const DURATION = 1.4; // segundos

/** Distância da câmera conforme o tamanho do país/estado. */
export function distanceFor(item: Pick<GeoItem, 'extent'>) {
  return Math.min(3, Math.max(1.2, 1.12 + item.extent / 40));
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Flight {
  fromDir: Vector3;
  rotation: Quaternion;
  fromDist: number;
  toDist: number;
  elapsed: number;
}

/**
 * Leva a câmera até o país ou estado em foco girando em volta do planeta
 * (interpolação esférica), em vez de atravessar o globo.
 */
/** Alvo da câmera: um país/estado ou um ponto (estádio). */
export type CameraTarget = Pick<GeoItem, 'centroid' | 'extent'> & { id: string };

export function CameraRig({
  focus,
  spin = true,
  reducedMotion = false,
}: {
  focus: CameraTarget | null;
  /** Giro lento do planeta na tela inicial (desligável). */
  spin?: boolean;
  /** Sem voo: a câmera vai direto ao destino. */
  reducedMotion?: boolean;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  // com o globo sob demanda (frameloop="demand"), cada quadro do voo é pedido
  const invalidate = useThree((s) => s.invalidate);
  const flight = useRef<Flight | null>(null);

  useEffect(() => {
    const fromDir = camera.position.clone().normalize();
    const fromDist = camera.position.length();
    const toDir = focus ? latLonToVector3(focus.centroid[1], focus.centroid[0]) : fromDir.clone();
    const toDist = focus ? distanceFor(focus) : PLANET_DISTANCE;

    flight.current = {
      fromDir,
      rotation: new Quaternion().setFromUnitVectors(fromDir, toDir),
      fromDist,
      toDist,
      elapsed: reducedMotion ? DURATION : 0,
    };
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.id, camera]);

  // ligar o giro (ou voltar ao planeta) precisa de um quadro para começar
  useEffect(() => {
    invalidate();
  }, [spin, invalidate]);

  useFrame((_, delta) => {
    if (controls) {
      // Gira mais devagar quando está perto, para não "voar" sobre o país.
      controls.rotateSpeed = Math.max(0.15, (camera.position.length() - 1) * 0.35);
      controls.autoRotate = spin && !focus && !flight.current;
    }

    const f = flight.current;
    if (!f) return;

    f.elapsed = Math.min(DURATION, f.elapsed + delta);
    const t = easeInOutCubic(f.elapsed / DURATION);
    const q = new Quaternion().slerp(f.rotation, t);
    const dist = f.fromDist + (f.toDist - f.fromDist) * t;

    camera.position.copy(f.fromDir).applyQuaternion(q).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);

    if (controls) {
      controls.enabled = false;
      if (f.elapsed >= DURATION) {
        controls.enabled = true;
        controls.update();
      }
    }
    if (f.elapsed >= DURATION) flight.current = null;
    else invalidate();
  });

  return null;
}
