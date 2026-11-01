import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { MatchEventDTO } from '@pf/shared';
import { BallIcon, CardIcon, SubIcon } from '../../components/icons';
import { playerPath } from '../../app/routes';
import { formatMinute } from '../../utils/format';

function Icon({ type }: { type: MatchEventDTO['type'] }) {
  switch (type) {
    case 'GOAL':
    case 'OWN_GOAL':
    case 'PENALTY_GOAL':
      return <BallIcon />;
    case 'MISSED_PENALTY':
      return <BallIcon opacity={0.35} />;
    case 'YELLOW':
      return <CardIcon color="#F2C230" />;
    case 'SECOND_YELLOW':
      return <CardIcon color="#D2452F" second="#F2C230" />;
    case 'RED':
      return <CardIcon color="#D2452F" />;
    case 'SUBSTITUTION':
      return <SubIcon />;
    case 'VAR':
      return (
        <span className="rounded bg-ink px-1 text-[9.5px] font-bold leading-4 text-white">VAR</span>
      );
  }
}

function describe(e: MatchEventDTO): { main: string; mainId?: number; sub?: string } {
  const player = e.player?.name ?? 'Jogador';
  const mainId = e.player?.id;
  switch (e.type) {
    case 'GOAL':
      return {
        main: player,
        mainId,
        sub: e.assist ? `assistência de ${e.assist.name}` : undefined,
      };
    case 'OWN_GOAL':
      return { main: player, mainId, sub: 'gol contra' };
    case 'PENALTY_GOAL':
      return { main: player, mainId, sub: 'de pênalti' };
    case 'MISSED_PENALTY':
      return { main: player, mainId, sub: 'perdeu o pênalti' };
    case 'SUBSTITUTION':
      // a API manda quem sai em "player" e quem entra em "assist"
      return { main: e.assist?.name ?? '?', mainId: e.assist?.id, sub: `sai ${player}` };
    case 'VAR':
      return { main: 'Revisão do VAR', sub: e.detail ?? undefined };
    default:
      return { main: player, mainId, sub: reason(e.detail) };
  }
}

/** "Yellow Card (Foul)" → "falta". */
function reason(detail: string | null) {
  const m = /\(([^)]+)\)/.exec(detail ?? '');
  if (!m) return undefined;
  const map: Record<string, string> = {
    Foul: 'falta',
    Argument: 'reclamação',
    'Time wasting': 'cera',
    'Unsportsmanlike conduct': 'conduta antidesportiva',
    Handball: 'mão na bola',
    'Professional foul last man': 'falta como último homem',
    Simulation: 'simulação',
    'Off the ball foul': 'falta sem bola',
    Roughing: 'jogo brusco',
  };
  return map[m[1]] ?? m[1].toLowerCase();
}

const isGoal = (e: MatchEventDTO) => ['GOAL', 'OWN_GOAL', 'PENALTY_GOAL'].includes(e.type);

function Divider({ children }: { children: ReactNode }) {
  return (
    <li className="relative flex items-center gap-3 py-2 text-[12.5px] text-muted" aria-hidden>
      <span className="h-px flex-1 bg-line" />
      {children}
      <span className="h-px flex-1 bg-line" />
    </li>
  );
}

export function EventTimeline({ events }: { events: MatchEventDTO[] }) {
  const rows: (MatchEventDTO | 'HT')[] = [];
  let addedHalfTime = false;
  for (const e of events) {
    if (!addedHalfTime && e.minute > 45) {
      rows.push('HT');
      addedHalfTime = true;
    }
    rows.push(e);
  }

  return (
    <ol>
      {rows.map((row, i) => {
        if (row === 'HT') return <Divider key="ht">Intervalo</Divider>;
        const e = row;
        const { main, mainId, sub } = describe(e);
        const cancelled = e.status === 'CANCELLED';
        const home = e.side !== 'away';
        const goal = isGoal(e);

        const text = (
          <div className={`min-w-0 ${home ? 'text-right' : ''} ${cancelled ? 'opacity-55' : ''}`}>
            <p
              className={`truncate text-[14.5px] ${goal ? 'font-semibold text-ink' : 'text-ink/90'} ${cancelled ? 'line-through' : ''}`}
            >
              {mainId ? (
                <Link to={playerPath(mainId)} className="hover:underline">
                  {main}
                </Link>
              ) : (
                main
              )}
            </p>
            {sub && <p className="truncate text-[12.5px] text-muted">{sub}</p>}
            {cancelled && <p className="text-[12.5px] font-semibold text-pin">anulado</p>}
            {e.status === 'CORRECTED' && <p className="text-[12.5px] text-muted">corrigido</p>}
          </div>
        );

        return (
          <li
            key={e.id ?? i}
            className={`grid grid-cols-[1fr_3.25rem_1fr] items-center gap-2 py-1.5 ${goal && !cancelled ? '-mx-2 rounded-lg bg-wash px-2' : ''}`}
          >
            <div className="flex min-w-0 items-center justify-end gap-2.5">
              {home && (
                <>
                  {text}
                  <span className="flex w-5 shrink-0 justify-center">
                    <Icon type={e.type} />
                  </span>
                </>
              )}
            </div>
            <span className="text-center text-[13px] font-semibold text-muted tabular">
              {formatMinute(e.minute, e.extraMinute)}
            </span>
            <div className="flex min-w-0 items-center gap-2.5">
              {!home && (
                <>
                  <span className="flex w-5 shrink-0 justify-center">
                    <Icon type={e.type} />
                  </span>
                  {text}
                </>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
