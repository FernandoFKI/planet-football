import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Vector3 } from 'three';
import type { MatchSummaryDTO, StadiumSummaryDTO } from '@pf/shared';
import { ClubCrest } from '../../components/ClubCrest';
import { formatMinute } from '../../utils/format';
import { latLonToVector3 } from '../../utils/geo';

const toCamera = new Vector3();

/**
 * Elemento HTML preso a um ponto do globo. Some quando o ponto vai para o lado
 * de trás do planeta (sem raycast: só o ângulo entre a normal e a câmera).
 */
function Anchored({
  lat,
  lng,
  children,
  z = 10,
}: {
  lat: number;
  lng: number;
  children: React.ReactNode;
  z?: number;
}) {
  const position = useMemo(() => latLonToVector3(lat, lng, 1.006), [lat, lng]);
  const normal = useMemo(() => position.clone().normalize(), [position]);
  const el = useRef<HTMLDivElement>(null);

  useFrame(({ camera }) => {
    if (!el.current) return;
    toCamera.copy(camera.position).sub(position).normalize();
    const facing = normal.dot(toCamera);
    const visible = facing > 0.12;
    el.current.style.opacity = visible ? String(Math.min(1, (facing - 0.12) * 6)) : '0';
    el.current.style.pointerEvents = visible ? 'auto' : 'none';
  });

  return (
    <Html position={position} zIndexRange={[z + 10, z]} style={{ pointerEvents: 'none' }}>
      <div ref={el} style={{ transition: 'opacity 120ms' }}>
        {children}
      </div>
    </Html>
  );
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

/** Alfinete de mapa clássico, desenhado em SVG: nítido em qualquer zoom. */
function PinShape({ active }: { active: boolean }) {
  return (
    <svg
      width={active ? 26 : 20}
      height={active ? 34 : 26}
      viewBox="0 0 20 26"
      className="drop-shadow-[0_2px_2px_rgba(22,35,45,0.35)] transition-[width,height] duration-150"
      aria-hidden
    >
      <path
        d="M10 25.5C10 25.5 1 15.8 1 9.6A9 9 0 0 1 19 9.6C19 15.8 10 25.5 10 25.5Z"
        fill={active ? '#16232D' : '#D2452F'}
        stroke="#fff"
        strokeWidth="1.6"
      />
      <circle cx="10" cy="9.6" r="3.4" fill="#fff" />
    </svg>
  );
}

export function StadiumPins({
  stadiums,
  selectedId,
  onSelect,
}: {
  stadiums: StadiumSummaryDTO[];
  selectedId: number | null;
  onSelect: (s: StadiumSummaryDTO) => void;
}) {
  const positions = useMemo(() => spreadPositions(stadiums), [stadiums]);
  return (
    <>
      {stadiums
        .filter((s) => positions.has(s.id))
        .map((s) => {
          const p = positions.get(s.id)!;
          const selected = s.id === selectedId;
          return (
            <Anchored key={s.id} lat={p.lat} lng={p.lng} z={selected ? 40 : 10}>
              <button
                type="button"
                onClick={() => onSelect(s)}
                className="group absolute bottom-0 left-0 -translate-x-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-pin focus-visible:ring-offset-2"
                aria-label={`Estádio ${s.name}`}
              >
                <PinShape active={selected} />
                <span
                  className={`pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-md bg-card py-1 pl-1.5 pr-2 text-[13px] font-semibold text-ink shadow-lift wdth-semi ${
                    selected ? 'flex' : 'hidden group-hover:flex group-focus-visible:flex'
                  }`}
                >
                  {s.clubs[0] && <ClubCrest club={s.clubs[0]} size={18} />}
                  {s.name}
                </span>
              </button>
            </Anchored>
          );
        })}
    </>
  );
}

export function LivePins({
  matches,
  onSelect,
}: {
  matches: MatchSummaryDTO[];
  onSelect: (m: MatchSummaryDTO) => void;
}) {
  return (
    <>
      {matches
        .filter((m) => m.location)
        .map((m) => (
          <Anchored key={m.id} lat={m.location!.lat} lng={m.location!.lng} z={60}>
            <button
              type="button"
              onClick={() => onSelect(m)}
              className="absolute left-0 top-0 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-card py-1 pl-2 pr-3 text-[13px] font-semibold text-ink shadow-lift outline-none ring-1 ring-pin/30 hover:ring-pin focus-visible:ring-2 focus-visible:ring-pin"
            >
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-pin-ping rounded-full bg-pin/60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-pin" />
              </span>
              <span className="flex items-center gap-1.5 tabular">
                <ClubCrest club={m.home} size={18} />
                {m.home.shortName ?? m.home.name} {m.homeScore ?? 0}–{m.awayScore ?? 0}{' '}
                {m.away.shortName ?? m.away.name}
                <ClubCrest club={m.away} size={18} />
              </span>
              <span className="font-medium text-pin tabular">
                {m.status === 'HALFTIME' ? 'int.' : formatMinute(m.minute, m.extraMinute)}
              </span>
            </button>
          </Anchored>
        ))}
    </>
  );
}
