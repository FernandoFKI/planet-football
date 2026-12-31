import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { Vector3 } from 'three';
import type { MatchSummaryDTO, StadiumSummaryDTO } from '@pf/shared';
import { ClubCrest } from '../../components/ClubCrest';
import { formatMinute } from '../../utils/format';
import { latLonToVector3 } from '../../utils/geo';

const toCamera = new Vector3();
const projected = new Vector3();

/** Lado do ponto voltado para a câmera a partir do qual o alfinete aparece. */
const FACING_MIN = 0.12;
/** Área de clique de cada alfinete (px), mesmo com o desenho menor. */
export const PIN_HIT = { width: 32, height: 36 };

/**
 * O clique num alfinete não pode chegar ao canvas: o drei Html fica dentro do
 * mesmo elemento que recebe os eventos do R3F, e o mapa embaixo (estado/país)
 * seria selecionado junto. Pelo React (não addEventListener): ele trata o evento
 * na raiz do Html, que fica abaixo do elemento do R3F; parar antes disso
 * impediria o próprio onClick do alfinete.
 */
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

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
    const visible = facing > FACING_MIN;
    el.current.style.opacity = visible ? String(Math.min(1, (facing - FACING_MIN) * 6)) : '0';
    el.current.style.pointerEvents = visible ? 'auto' : 'none';
  });

  return (
    <Html position={position} zIndexRange={[z + 10, z]} style={{ pointerEvents: 'none' }}>
      <div
        ref={el}
        style={{ transition: 'opacity 120ms' }}
        onPointerDown={stop}
        onPointerUp={stop}
        onClick={stop}
      >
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

export interface ScreenPin {
  id: number;
  x: number;
  y: number;
}

/**
 * Alfinetes perto demais na tela (áreas de clique se sobrepondo) são arrumados
 * num bloco compacto, em linhas e colunas, centrado onde eles estavam: dois
 * ficam lado a lado; seis no mesmo ponto (os estádios de Londres no centro da
 * cidade) viram 3 x 2, sem uma fila comprida que sairia do país. Dentro do bloco,
 * quem estava mais acima fica na linha de cima e quem estava à esquerda, à
 * esquerda. Blocos que encostam em vizinhos se afastam o mínimo. Vale em
 * qualquer zoom; devolve o deslocamento em px de quem mexeu.
 */
export function separatePins(
  pins: ScreenPin[],
  // 2 px de folga: o drei arredonda a posição de cada alfinete
  gap = { width: PIN_HIT.width + 2, height: PIN_HIT.height },
) {
  const parent = pins.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < pins.length; i++)
    for (let j = i + 1; j < pins.length; j++)
      if (
        Math.abs(pins[i].x - pins[j].x) < gap.width &&
        Math.abs(pins[i].y - pins[j].y) < gap.height
      )
        parent[root(j)] = root(i);

  // Cada grupo vira um bloco em volta de onde estava.
  const groups = new Map<number, number[]>();
  pins.forEach((_, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), i]));
  const placed = pins.map((p) => ({ x: p.x, y: p.y }));
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const cols = Math.ceil(Math.sqrt(group.length));
    const rows = Math.ceil(group.length / cols);
    const cx = group.reduce((sum, i) => sum + pins[i].x, 0) / group.length;
    const cy = group.reduce((sum, i) => sum + pins[i].y, 0) / group.length;
    const by = (a: number, b: number) => pins[a].id - pins[b].id;
    const byY = [...group].sort(
      (a, b) => pins[a].y - pins[b].y || pins[a].x - pins[b].x || by(a, b),
    );
    for (let r = 0; r < rows; r++) {
      const row = byY
        .slice(r * cols, r * cols + cols)
        .sort((a, b) => pins[a].x - pins[b].x || by(a, b));
      row.forEach((i, c) => {
        placed[i] = {
          x: cx + (c - (row.length - 1) / 2) * gap.width,
          y: cy + (r - (rows - 1) / 2) * gap.height,
        };
      });
    }
  }

  // Bloco que encostou num vizinho: os dois se afastam o mínimo, pelo eixo mais
  // curto, metade para cada lado. Poucas voltas bastam e ninguém sai de perto da
  // sua cidade (juntar tudo num bloco só apagaria a geografia).
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (let i = 0; i < pins.length; i++)
      for (let j = i + 1; j < pins.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const px = gap.width - Math.abs(dx);
        const py = gap.height - Math.abs(dy);
        if (px <= 0.01 || py <= 0.01) continue;
        moved = true;
        const sign = (d: number) => (d > 0 || (d === 0 && pins[j].id > pins[i].id) ? 1 : -1);
        if (px / gap.width <= py / gap.height) {
          a.x -= (sign(dx) * px) / 2;
          b.x += (sign(dx) * px) / 2;
        } else {
          a.y -= (sign(dy) * py) / 2;
          b.y += (sign(dy) * py) / 2;
        }
      }
    if (!moved) break;
  }

  const out = new Map<number, { dx: number; dy: number }>();
  pins.forEach((p, i) => {
    const dx = placed[i].x - p.x;
    const dy = placed[i].y - p.y;
    if (dx || dy) out.set(p.id, { dx, dy });
  });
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
        fill={active ? 'rgb(var(--pf-ink))' : 'rgb(var(--pf-pin))'}
        stroke="#fff"
        strokeWidth="1.6"
      />
      <circle cx="10" cy="9.6" r="3.4" fill={active ? 'rgb(var(--pf-card))' : '#fff'} />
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
  const points = useMemo(
    () =>
      [...positions].map(([id, p]) => {
        const v = latLonToVector3(p.lat, p.lng, 1.006);
        return { id, v, normal: v.clone().normalize() };
      }),
    [positions],
  );
  const nodes = useRef(new Map<number, HTMLElement>());

  // Projeta os alfinetes visíveis na tela e afasta os que se sobrepõem.
  useFrame(({ camera, size }) => {
    const screen: ScreenPin[] = [];
    for (const p of points) {
      toCamera.copy(camera.position).sub(p.v).normalize();
      if (p.normal.dot(toCamera) <= FACING_MIN) continue;
      projected.copy(p.v).project(camera);
      screen.push({
        id: p.id,
        x: ((projected.x + 1) / 2) * size.width,
        y: ((1 - projected.y) / 2) * size.height,
      });
    }
    const offsets = separatePins(screen);
    for (const [id, node] of nodes.current) {
      const o = offsets.get(id);
      const next = o ? `translate(${o.dx.toFixed(1)}px, ${o.dy.toFixed(1)}px)` : '';
      if (node.style.transform !== next) node.style.transform = next;
    }
  });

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
                ref={(node) => {
                  if (node) nodes.current.set(s.id, node);
                  else nodes.current.delete(s.id);
                }}
                type="button"
                onClick={() => onSelect(s)}
                style={{
                  width: PIN_HIT.width,
                  height: PIN_HIT.height,
                  marginLeft: -PIN_HIT.width / 2,
                }}
                className="group absolute bottom-0 left-0 flex items-end justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-pin focus-visible:ring-offset-2"
                aria-label={`Estádio ${s.name}`}
                data-stadium-id={s.id}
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
