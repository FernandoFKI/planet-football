import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Quaternion, Vector3, type Group, type Mesh } from 'three';
import type { StadiumSummaryDTO } from '@pf/shared';
import { latLonToVector3 } from '../../utils/geo';
import { globeTheme as t } from './theme';

const UP = new Vector3(0, 1, 0);

interface StadiumMarkersProps {
  stadiums: StadiumSummaryDTO[];
  selectedId: number | null;
  onSelect: (stadium: StadiumSummaryDTO) => void;
}

/**
 * Estádios no mesmo ponto (ex.: localização só pela cidade) são afastados num
 * pequeno círculo, só no desenho, para não ficarem um em cima do outro.
 */
export function spreadPositions(stadiums: StadiumSummaryDTO[], radiusDeg = 0.05) {
  const groups = new Map<string, StadiumSummaryDTO[]>();
  for (const s of stadiums) {
    if (!s.location) continue;
    const key = `${s.location.lat.toFixed(3)},${s.location.lng.toFixed(3)}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const out = new Map<number, { lat: number; lng: number }>();
  for (const list of groups.values()) {
    list.forEach((s, i) => {
      const { lat, lng } = s.location!;
      if (list.length === 1) return out.set(s.id, { lat, lng });
      const a = (i / list.length) * Math.PI * 2;
      out.set(s.id, { lat: lat + Math.sin(a) * radiusDeg, lng: lng + Math.cos(a) * radiusDeg });
    });
  }
  return out;
}

/** Alfinetes de estádio sobre o globo. O tamanho acompanha o zoom para continuar legível. */
export function StadiumMarkers({ stadiums, selectedId, onSelect }: StadiumMarkersProps) {
  const positions = useMemo(() => spreadPositions(stadiums), [stadiums]);
  return (
    <group>
      {stadiums
        .filter((s) => positions.has(s.id))
        .map((s) => (
          <Marker
            key={s.id}
            stadium={s}
            point={positions.get(s.id)!}
            selected={s.id === selectedId}
            onSelect={() => onSelect(s)}
          />
        ))}
    </group>
  );
}

function Marker({
  stadium,
  point,
  selected,
  onSelect,
}: {
  stadium: StadiumSummaryDTO;
  point: { lat: number; lng: number };
  selected: boolean;
  onSelect: () => void;
}) {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const { lat, lng } = point;

  const position = latLonToVector3(lat, lng, 1.006);
  const orientation = new Quaternion().setFromUnitVectors(UP, position.clone().normalize());

  useFrame(({ camera, clock }) => {
    // escala proporcional à distância da câmera até a superfície
    const s = Math.max(0.15, camera.position.length() - 1) * 0.06;
    group.current?.scale.setScalar(s);
    if (ring.current) {
      const pulse = (clock.elapsedTime * 0.8) % 1;
      ring.current.scale.setScalar(1 + pulse * 1.6);
      (ring.current.material as { opacity: number }).opacity = 0.6 * (1 - pulse);
    }
  });

  const color = selected ? t.landSelected : t.marker;
  const active = hovered || selected;

  return (
    <group ref={group} position={position} quaternion={orientation}>
      {/* área de clique maior que o desenho */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'grab';
        }}
        position={[0, 0.5, 0]}
      >
        <sphereGeometry args={[0.9, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 1, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 1.1, 0]}>
        <sphereGeometry args={[active ? 0.34 : 0.26, 16, 16]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.35, 0.45, 32]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} />
      </mesh>

      {active && (
        <Html position={[0, 1.7, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full bg-night/90 py-1 pl-1.5 pr-3 font-display text-lg font-bold text-chalk shadow-lg ring-1 ring-chalk/15">
            {stadium.clubs
              .slice(0, 2)
              .map((c) =>
                c.logoUrl ? (
                  <img key={c.id} src={c.logoUrl} alt="" className="h-6 w-6 object-contain" />
                ) : null,
              )}
            <span className={stadium.clubs.some((c) => c.logoUrl) ? '' : 'pl-1.5'}>
              {stadium.name}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}
