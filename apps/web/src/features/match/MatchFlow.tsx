import type { ClubSummaryDTO, MatchDTO, MatchEventDTO } from '@pf/shared';
import { ClubCrest } from '../../components/ClubCrest';
import { BallIcon } from '../../components/icons';
import { formatMinute, isLive } from '../../utils/format';

const GOALS = new Set(['GOAL', 'OWN_GOAL', 'PENALTY_GOAL']);
const CARDS: Record<string, string> = {
  YELLOW: '#F2C230',
  SECOND_YELLOW: '#D2452F',
  RED: '#D2452F',
};

/**
 * Posição do lance na faixa (0 a 100). Acréscimos do 1º tempo ficam encostados no
 * intervalo; a faixa vai até 90 + os acréscimos do 2º tempo (no mínimo 95).
 */
export function flowPosition(minute: number, extra: number | null, end: number) {
  const m =
    minute <= 45
      ? Math.min(45, minute) + (extra ? Math.min(extra, 6) * 0.15 : 0)
      : minute + (extra ?? 0);
  return Math.max(0, Math.min(100, (m / end) * 100));
}

export function flowEnd(events: MatchEventDTO[], current: number | null) {
  const last = Math.max(
    current ?? 0,
    ...events.filter((e) => e.minute > 45).map((e) => e.minute + (e.extraMinute ?? 0)),
  );
  return Math.max(95, last + 2);
}

function Marker({ e, end, top }: { e: MatchEventDTO; end: number; top: boolean }) {
  const left = `${flowPosition(e.minute, e.extraMinute, end)}%`;
  const minute = formatMinute(e.minute, e.extraMinute);
  const who = e.player?.name ?? '';
  if (GOALS.has(e.type)) {
    const label = `${e.type === 'OWN_GOAL' ? 'Gol contra' : 'Gol'} de ${who}, ${minute}`;
    return (
      <span
        className={`absolute flex -translate-x-1/2 items-center gap-px ${top ? 'bottom-1/2 mb-3 flex-col-reverse' : 'top-1/2 mt-3 flex-col'}`}
        style={{ left }}
        title={label}
      >
        <BallIcon width={14} height={14} />
        <span className="text-[10.5px] font-semibold leading-tight text-muted tabular">
          {minute}
        </span>
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  const color = CARDS[e.type];
  if (!color) return null;
  return (
    <span
      className={`absolute h-[8px] w-[5.5px] -translate-x-1/2 rounded-[1.5px] ${top ? 'bottom-1/2 mb-[3px]' : 'top-1/2 mt-[3px]'}`}
      style={{ left, background: color }}
      title={`${e.type === 'YELLOW' ? 'Amarelo' : 'Vermelho'} para ${who}, ${minute}`}
    />
  );
}

/** Faixa do jogo: gols e cartões de cada time ao longo dos 90 minutos. */
export function MatchFlow({
  match,
  events,
}: {
  match: Pick<MatchDTO, 'status' | 'minute'> & { home: ClubSummaryDTO; away: ClubSummaryDTO };
  events: MatchEventDTO[];
}) {
  const valid = events.filter(
    (e) => e.status !== 'CANCELLED' && (GOALS.has(e.type) || e.type in CARDS),
  );
  const live = isLive(match.status);
  const end = flowEnd(events, live ? match.minute : null);
  const progress = live && match.minute ? flowPosition(match.minute, null, end) : 100;
  const half = flowPosition(45, null, end);

  return (
    <figure className="mb-5" aria-label="Resumo visual dos gols e cartões">
      <div className="flex gap-2">
        <div className="flex h-[84px] w-5 shrink-0 flex-col justify-between py-2">
          <ClubCrest club={match.home} size={20} />
          <ClubCrest club={match.away} size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative mx-4 h-[84px]">
            <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-line" />
            <div
              className={`absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full ${live ? 'bg-pin' : 'bg-ink/30'}`}
              style={{ width: `${progress}%` }}
            />
            <div
              className="absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-muted/70"
              style={{ left: `${half}%` }}
            />
            {valid.map((e) => (
              <Marker key={e.id} e={e} end={end} top={e.side !== 'away'} />
            ))}
          </div>
          <div className="relative mx-4 h-4 text-[10.5px] text-faint tabular">
            <span className="absolute left-0 -translate-x-1/2">0'</span>
            <span className="absolute -translate-x-1/2" style={{ left: `${half}%` }}>
              Intervalo
            </span>
            <span className="absolute right-0 translate-x-1/2">
              {Math.round(end) > 95 ? `${Math.round(end) - 2}'` : "90'"}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}
