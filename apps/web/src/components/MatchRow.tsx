import { Link } from 'react-router-dom';
import type { MatchSummaryDTO } from '@pf/shared';
import { matchPath } from '../app/routes';
import { formatKickoff, formatMinute, isLive } from '../utils/format';
import { ClubCrest } from './ClubCrest';
import { usePreloadImages } from './MediaImage';

const CREST = 24;
/** Partidas no topo da lista, visíveis sem rolar. */
const TOP_ROWS = 4;

/**
 * Linha de partida para listas. Sem caixa própria: as linhas se separam por
 * um fio, como numa tabela de jornal de domingo.
 */
export function MatchRow({
  match,
  showMeta = true,
  timeOnly = false,
  priority = false,
}: {
  match: MatchSummaryDTO;
  showMeta?: boolean;
  /** Lista de um dia só (agenda): mostra o horário em vez da data. */
  timeOnly?: boolean;
  /** Visível logo de cara: escudos sem loading="lazy". */
  priority?: boolean;
}) {
  const { date, time } = formatKickoff(match.scheduledAtUtc);
  const live = isLive(match.status);
  const hasScore = match.homeScore !== null && match.status !== 'SCHEDULED';
  const homeWon = hasScore && match.homeScore! > match.awayScore!;
  const awayWon = hasScore && match.awayScore! > match.homeScore!;

  return (
    <Link
      to={matchPath(match.id)}
      className="group -mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-wash"
    >
      {showMeta && (
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[12.5px] text-muted">
          <span className="truncate">
            {match.round ?? match.competition.name}
            <span className="text-faint">, </span>
            {timeOnly ? time : date}
          </span>
          {live ? (
            <span className="shrink-0 font-semibold text-pin">
              {match.status === 'HALFTIME'
                ? 'Intervalo'
                : formatMinute(match.minute, match.extraMinute)}
            </span>
          ) : (
            <span className="shrink-0">{match.status === 'SCHEDULED' ? time : 'Encerrado'}</span>
          )}
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <span className="flex min-w-0 items-center gap-2.5">
          <ClubCrest club={match.home} size={CREST} priority={priority} />
          <span
            className={`truncate text-[15px] ${homeWon ? 'font-semibold text-ink' : 'text-ink/85'}`}
          >
            {match.home.shortName ?? match.home.name}
          </span>
        </span>
        <span
          className={`min-w-[4.25rem] rounded-md px-2 py-0.5 text-center text-[17px] font-bold tabular wdth-semi ${
            live ? 'bg-pin-soft text-pin' : hasScore ? 'bg-wash text-ink' : 'text-muted'
          }`}
        >
          {hasScore ? `${match.homeScore} – ${match.awayScore}` : time}
        </span>
        <span className="flex min-w-0 items-center justify-end gap-2.5">
          <span
            className={`truncate text-right text-[15px] ${awayWon ? 'font-semibold text-ink' : 'text-ink/85'}`}
          >
            {match.away.shortName ?? match.away.name}
          </span>
          <ClubCrest club={match.away} size={CREST} priority={priority} />
        </span>
      </div>
    </Link>
  );
}

/** Lista com fios entre as linhas. */
export function MatchList({
  matches,
  showMeta,
  timeOnly,
}: {
  matches: MatchSummaryDTO[];
  showMeta?: boolean;
  timeOnly?: boolean;
}) {
  usePreloadImages(
    matches.flatMap((m) => [m.home.logoUrl, m.away.logoUrl]),
    CREST,
  );
  return (
    <ul className="divide-y divide-line">
      {matches.map((m, i) => (
        <li key={m.id}>
          <MatchRow match={m} showMeta={showMeta} timeOnly={timeOnly} priority={i < TOP_ROWS} />
        </li>
      ))}
    </ul>
  );
}
