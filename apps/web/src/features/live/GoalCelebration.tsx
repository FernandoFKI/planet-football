import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LIVE_ROOM, type ScoreUpdate } from '@pf/shared';
import { matchPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { useLiveRoom } from '../../hooks/useLive';
import { useDisplay } from '../../app/display';
import { INK, readableColor } from '../../utils/color';
import { formatMinute } from '../../utils/format';

const DURATION = 4200;

/**
 * Aviso de gol (e de gol anulado) para qualquer partida ao vivo (ARCHITECTURE.md §10).
 * Um cartão discreto que desce do topo, com a cor do clube na lateral.
 */
export function GoalCelebration() {
  const { dark } = useDisplay();
  const navigate = useNavigate();
  const [queue, setQueue] = useState<ScoreUpdate[]>([]);
  const [leaving, setLeaving] = useState(false);
  // com o mouse em cima ou o foco no aviso, ele não some
  const [paused, setPaused] = useState(false);
  const current = queue[0] ?? null;

  useLiveRoom(LIVE_ROOM, {
    'score:update': (u) => setQueue((q) => [...q, u].slice(-4)),
  });

  const next = useCallback(() => {
    setLeaving(true);
    setTimeout(() => {
      setQueue((q) => q.slice(1));
      setLeaving(false);
    }, 300);
  }, []);

  useEffect(() => {
    if (!current || paused) return;
    const timer = setTimeout(next, DURATION);
    return () => clearTimeout(timer);
  }, [current, next, paused]);

  if (!current) return null;

  const goal = current.direction === 'up';
  const team = current.side === 'home' ? current.home : current.away;
  const stripe = goal
    ? readableColor(team.primaryColor, team.secondaryColor, INK, dark)
    : 'rgb(var(--pf-pin))';
  const teamName = team.shortName ?? team.name;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-28 z-[120] flex justify-center px-3 sm:top-24"
      role="status"
    >
      <button
        type="button"
        onClick={() => {
          navigate(matchPath(current.matchId));
          next();
        }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className={`pointer-events-auto relative flex w-full max-w-sm items-center gap-4 overflow-hidden rounded-2xl border border-line bg-card py-3.5 pl-5 pr-4 text-left shadow-panel ${
          leaving ? 'animate-fade-out' : 'animate-slide-down'
        }`}
      >
        <span
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ background: stripe }}
          aria-hidden
        />
        <ClubCrest club={team} size={44} priority />
        <span className="min-w-0 flex-1">
          <span
            className={`block text-[20px] font-bold leading-tight wdth-semi ${goal ? 'text-ink' : 'text-pin'}`}
          >
            {goal ? `Gol do ${teamName}!` : 'Gol anulado'}
          </span>
          <span className="block truncate text-[13.5px] text-muted">
            {goal ? (current.scorer ?? teamName) : `O VAR tirou o gol do ${teamName}`}
            {current.minute !== null && <>, {formatMinute(current.minute, current.extraMinute)}</>}
          </span>
        </span>
        <span className="shrink-0 rounded-lg bg-wash px-2.5 py-1 text-[20px] font-bold text-ink tabular wdth-semi">
          {current.homeScore}–{current.awayScore}
        </span>
      </button>
    </div>
  );
}
