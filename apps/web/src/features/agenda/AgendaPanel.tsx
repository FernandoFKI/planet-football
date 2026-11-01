import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LIVE_ROOM, type MatchSummaryDTO } from '@pf/shared';
import { agendaPath, competitionPath } from '../../app/routes';
import { BackIcon, ChevronRight } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { MatchList } from '../../components/MatchRow';
import { Panel, SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { useLiveVersion } from '../../hooks/useLive';
import { api } from '../../services/api';
import {
  addDays,
  addMonths,
  formatDayTitle,
  formatMonthTitle,
  monthBounds,
  monthGrid,
  todayLocal,
  tzOffsetFor,
} from '../../utils/format';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Partidas do dia agrupadas por campeonato, na ordem do primeiro jogo de cada um. */
export function groupByCompetition(matches: MatchSummaryDTO[]) {
  const groups = new Map<
    number,
    { competition: MatchSummaryDTO['competition']; matches: MatchSummaryDTO[] }
  >();
  for (const m of [...matches].sort((a, b) => a.scheduledAtUtc.localeCompare(b.scheduledAtUtc))) {
    const g = groups.get(m.competition.id) ?? { competition: m.competition, matches: [] };
    g.matches.push(m);
    groups.set(m.competition.id, g);
  }
  return [...groups.values()];
}

function MonthCalendar({ date, today }: { date: string; today: string }) {
  const navigate = useNavigate();
  const { first, last } = monthBounds(date);
  const offset = tzOffsetFor(first);
  const days = useApi(`days:${first}:${offset}`, (s) => api.matchDays(first, last, offset, s));
  const counts = useMemo(() => new Map((days.data ?? []).map((d) => [d.date, d])), [days.data]);
  const go = (d: string) => navigate(agendaPath(d), { replace: true });

  return (
    <div className="rounded-2xl border border-line p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => go(addMonths(date, -1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-wash"
          aria-label="Mês anterior"
        >
          <BackIcon width={16} height={16} />
        </button>
        <p className="text-[15px] font-semibold text-ink wdth-semi" aria-live="polite">
          {formatMonthTitle(date)}
        </p>
        <button
          type="button"
          onClick={() => go(addMonths(date, 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink hover:bg-wash"
          aria-label="Próximo mês"
        >
          <ChevronRight width={16} height={16} />
        </button>
      </div>
      <table className="w-full table-fixed text-center">
        <thead>
          <tr>
            {WEEKDAYS.map((w, i) => (
              <th key={i} className="pb-1 text-[11.5px] font-medium text-faint" scope="col">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(date).map((week, i) => (
            <tr key={i}>
              {week.map((d, j) => {
                if (!d) return <td key={j} />;
                const info = counts.get(d);
                const selected = d === date;
                return (
                  <td key={j} className="p-0.5">
                    <button
                      type="button"
                      onClick={() => go(d)}
                      aria-pressed={selected}
                      aria-label={`${formatDayTitle(d)}${info ? `, ${info.count} ${info.count === 1 ? 'partida' : 'partidas'}` : ''}`}
                      className={`relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-[13.5px] tabular transition-colors ${
                        selected
                          ? 'bg-ink font-semibold text-white'
                          : info
                            ? 'font-semibold text-ink hover:bg-wash'
                            : 'text-faint hover:bg-wash'
                      } ${d === today && !selected ? 'ring-1 ring-inset ring-ink/30' : ''}`}
                    >
                      {Number(d.slice(8))}
                      {info && (
                        <span
                          className={`absolute bottom-1 h-1 w-1 rounded-full ${
                            info.live ? 'bg-pin' : selected ? 'bg-white' : 'bg-ocean'
                          }`}
                          aria-hidden
                        />
                      )}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayMatches({ date }: { date: string }) {
  const offset = tzOffsetFor(date);
  const version = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const matches = useApi(`day:${date}:${offset}:${version}`, (s) =>
    api.matchesOnDate(date, offset, s),
  );
  const groups = useMemo(() => groupByCompetition(matches.data ?? []), [matches.data]);
  const navigate = useNavigate();
  const go = (d: string) => navigate(agendaPath(d), { replace: true });

  return (
    <section className="mt-6">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="text-[17px] font-semibold text-ink wdth-semi">{formatDayTitle(date)}</h3>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={() => go(addDays(date, -1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-ink hover:border-ink/30"
            aria-label="Dia anterior"
          >
            <BackIcon width={16} height={16} />
          </button>
          <button
            type="button"
            onClick={() => go(addDays(date, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-ink hover:border-ink/30"
            aria-label="Dia seguinte"
          >
            <ChevronRight width={16} height={16} />
          </button>
        </div>
      </div>
      {matches.status === 'error' && <ErrorBox error={matches.error} />}
      {matches.status === 'loading' && !matches.data && <Loading />}
      {matches.data?.length === 0 && (
        <Empty>Nenhuma partida neste dia. Os dias com jogo têm um ponto no calendário.</Empty>
      )}
      {groups.map((g) => (
        <div key={g.competition.id} className="mt-4">
          <Link
            to={competitionPath(g.competition.id)}
            className="mb-1 inline-flex items-center gap-2 text-[13.5px] font-medium text-muted hover:text-ink"
          >
            <Logo src={g.competition.logoUrl} fallback={acronym(g.competition.name)} size={20} />
            {g.competition.name}
          </Link>
          <MatchList matches={g.matches} timeOnly />
        </div>
      ))}
    </section>
  );
}

export function AgendaPanel({ onClose }: { onClose: () => void }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const today = todayLocal();
  const param = params.get('d');
  const date = isDate(param) ? param : null;

  // Sem data na URL: abre no dia com jogo mais perto de hoje.
  const nearest = useApi(date ? null : `nearest:${today}`, (s) =>
    api.nearestMatchDay(today, tzOffsetFor(today), s),
  );
  useEffect(() => {
    if (date || nearest.status !== 'success') return;
    navigate(agendaPath(nearest.data.date ?? today), { replace: true });
  }, [date, nearest, navigate, today]);

  const liveVersion = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const live = useApi(`agenda-live:${liveVersion}`, (s) => api.live(s));

  return (
    <Panel kicker="Agenda" title="Jogos" onClose={onClose}>
      {!!live.data?.length && (
        <section className="mb-6">
          <SectionTitle aside={<span className="text-pin">agora</span>}>Ao vivo</SectionTitle>
          <MatchList matches={live.data} />
        </section>
      )}

      {nearest.status === 'error' && <ErrorBox error={nearest.error} />}
      {!date && nearest.status !== 'error' && <Loading />}
      {date && (
        <>
          <MonthCalendar date={date} today={today} />
          {date !== today && (
            <button
              type="button"
              onClick={() => navigate(agendaPath(today), { replace: true })}
              className="mt-2 text-[13.5px] text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-pin"
            >
              Ir para hoje
            </button>
          )}
          <DayMatches date={date} />
        </>
      )}

      <Link
        to="/live"
        className="group mt-8 flex items-center justify-between rounded-2xl bg-wash px-4 py-3 transition-colors hover:bg-line/60"
      >
        <span>
          <span className="block text-[15px] font-semibold text-ink">Reviver uma partida</span>
          <span className="text-[13px] text-muted">
            Um jogo real reapresentado como se fosse agora
          </span>
        </span>
        <ChevronRight className="text-faint transition-transform group-hover:translate-x-0.5" />
      </Link>
    </Panel>
  );
}
