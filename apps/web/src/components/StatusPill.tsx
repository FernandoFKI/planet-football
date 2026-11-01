import type { MatchStatus } from '@pf/shared';
import { formatMinute, isLive, statusLabel } from '../utils/format';

/** Situação da partida em texto; só o ao vivo ganha cor (o vermelho do alfinete). */
export function StatusPill({
  status,
  minute,
  extraMinute,
}: {
  status: MatchStatus;
  minute: number | null;
  extraMinute: number | null;
}) {
  if (isLive(status)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-pin">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-pin-ping rounded-full bg-pin/60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-pin" />
        </span>
        {status === 'HALFTIME' ? 'Intervalo' : `Ao vivo, ${formatMinute(minute, extraMinute)}`}
      </span>
    );
  }
  return <span className="text-[13px] text-muted">{statusLabel(status)}</span>;
}
