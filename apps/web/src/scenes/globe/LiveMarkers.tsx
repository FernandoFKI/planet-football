import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Quaternion, Vector3, type Group, type Mesh } from 'three';
import type { MatchSummaryDTO } from '@pf/shared';
import { formatMinute } from '../../utils/format';
import { latLonToVector3 } from '../../utils/geo';

const UP = new Vector3(0, 1, 0);

/** Partidas ao vivo no globo: anel vermelho pulsando e placar flutuante. */
export function LiveMarkers({
  matches,
  onSelect,
}: {
  matches: MatchSummaryDTO[];
  onSelect: (m: MatchSummaryDTO) => void;
}) {
  return (
    <group>
      {matches
        .filter((m) => m.location)
        .map((m) => (
          <LiveMarker key={m.id} match={m} onSelect={() => onSelect(m)} />
        ))}
    </group>
  );
}

function LiveMarker({ match, onSelect }: { match: MatchSummaryDTO; onSelect: () => void }) {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const position = latLonToVector3(match.location!.lat, match.location!.lng, 1.004);
  const orientation = new Quaternion().setFromUnitVectors(UP, position.clone().normalize());

  useFrame(({ camera, clock }) => {
    group.current?.scale.setScalar(Math.max(0.15, camera.position.length() - 1) * 0.07);
    if (ring.current) {
      const pulse = (clock.elapsedTime * 1.2) % 1;
      ring.current.scale.setScalar(1 + pulse * 2.4);
      (ring.current.material as { opacity: number }).opacity = 0.8 * (1 - pulse);
    }
  });

  const label = `${match.home.shortName ?? match.home.name} ${match.homeScore ?? 0}–${match.awayScore ?? 0} ${match.away.shortName ?? match.away.name}`;

  return (
    <group ref={group} position={position} quaternion={orientation}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.32, 24]} />
        <meshBasicMaterial color="#F87171" />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[0.36, 0.48, 32]} />
        <meshBasicMaterial color="#F87171" transparent depthWrite={false} />
      </mesh>
      <Html position={[0, 0.9, 0]} center zIndexRange={[25, 0]}>
        <button
          type="button"
          onClick={onSelect}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-night/90 px-2.5 py-1 text-xs font-semibold text-chalk shadow-lg ring-1 ring-red-400/50 hover:ring-floodlight"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />
          {label}
          <span className="font-normal text-red-300">
            {match.status === 'HALFTIME' ? 'Int.' : formatMinute(match.minute, match.extraMinute)}
          </span>
        </button>
      </Html>
    </group>
  );
}
