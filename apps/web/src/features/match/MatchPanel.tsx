import { useState } from 'react';
import { Link } from 'react-router-dom';
import { matchRoom, type ClubSummaryDTO, type MatchDTO } from '@pf/shared';
import { clubPath, competitionPath, stadiumPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { Panel } from '../../components/Panel';
import { TabPanel, Tabs, useQueryState } from '../../components/Tabs';
import { ShareButton } from '../../components/ShareButton';
import { StatusPill } from '../../components/StatusPill';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { useLiveVersion } from '../../hooks/useLive';
import { api } from '../../services/api';
import { formatKickoff, isLive, localKickoff } from '../../utils/format';
import { EventTimeline } from './EventTimeline';
import { HeadToHead } from './HeadToHead';
import { MatchFlow } from './MatchFlow';
import { LineupView } from './LineupPitch';
import { StatBars } from './StatBars';

function Side({ club }: { club: ClubSummaryDTO }) {
  return (
    <Link
      to={clubPath(club.id)}
      className="flex min-w-0 flex-col items-center gap-2 text-center transition-opacity hover:opacity-75"
    >
      {/* um escudo só (sem baixar duas vezes), um pouco menor no celular */}
      <span className="-my-1.5 flex scale-[0.78] sm:my-0 sm:scale-100">
        <ClubCrest club={club} size={54} priority />
      </span>
      <span className="w-full truncate text-[14px] font-semibold text-ink wdth-semi sm:text-[15px]">
        {club.shortName ?? club.name}
      </span>
    </Link>
  );
}

export function MatchPanel({ state, onClose }: { state: ApiState; onClose: () => void }) {
  if (state.status === 'error') {
    return (
      <Panel kicker="Partida" onClose={onClose}>
        <ErrorBox error={state.error} />
      </Panel>
    );
  }
  const match = state.data;
  if (!match) {
    return (
      <Panel kicker="Partida" onClose={onClose}>
        <Loading />
      </Panel>
    );
  }

  const { date, time } = formatKickoff(match.scheduledAtUtc);
  const localTime = localKickoff(
    match.scheduledAtUtc,
    match.stadium?.timeZone,
    match.stadium?.cityName,
  );
  const hasScore = match.homeScore !== null && match.status !== 'SCHEDULED';
  const live = isLive(match.status);
  const kicker = (
    <>
      <Link to={competitionPath(match.competition.id)} className="hover:text-ink">
        {match.competition.name}
      </Link>
      {match.round && <span>, {match.round.toLowerCase()}</span>}
    </>
  );

  return (
    <Panel
      kicker={kicker}
      onClose={onClose}
      closeLabel="Voltar"
      label={`Partida ${match.home.shortName ?? match.home.name} x ${match.away.shortName ?? match.away.name}`}
      actions={
        <span className="sm:hidden">
          <ShareButton
            compact
            title={`${match.home.shortName ?? match.home.name} x ${match.away.shortName ?? match.away.name}`}
            text={shareText(match)}
          />
        </span>
      }
    >
      <div
        className={`-mx-2 rounded-2xl px-2 pb-3 pt-1 sm:pb-4 sm:pt-3 ${live ? 'bg-pin-soft/50' : ''}`}
      >
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Side club={match.home} />
          <div
            key={`${match.homeScore}-${match.awayScore}`}
            className={`rounded-xl px-2 text-center ${live ? 'animate-score-flash' : ''}`}
            aria-hidden
          >
            {hasScore ? (
              <span className="text-[44px] font-bold leading-none text-ink tabular wdth-semi sm:text-[52px]">
                {match.homeScore}
                <span className="mx-1.5 font-normal text-faint">–</span>
                {match.awayScore}
              </span>
            ) : (
              <span className="text-[36px] font-semibold leading-none text-ink tabular wdth-semi">
                {time}
              </span>
            )}
          </div>
          <Side club={match.away} />
        </div>
        {/* placar em texto para leitores de tela; ao vivo, cada gol é anunciado */}
        <p className="sr-only" aria-live={live ? 'polite' : 'off'} aria-atomic>
          {hasScore
            ? `${match.home.shortName ?? match.home.name} ${match.homeScore}, ${match.away.shortName ?? match.away.name} ${match.awayScore}`
            : `Começa às ${time}`}
        </p>
        <div className="mt-2 text-center sm:mt-3">
          <StatusPill status={match.status} minute={match.minute} extraMinute={match.extraMinute} />
          {match.homePenalties !== null && (
            <p className="mt-0.5 text-[13px] text-muted">
              Pênaltis {match.homePenalties} – {match.awayPenalties}
            </p>
          )}
        </div>
      </div>

      <p className="mt-2 text-center text-[13px] leading-relaxed text-muted sm:mt-3 sm:text-[13.5px]">
        {date}, {time}
        {localTime && <> ({localTime})</>}
        {match.stadium && (
          <>
            {' '}
            no{' '}
            <Link
              to={stadiumPath(match.stadium.id)}
              className="font-medium text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-pin"
            >
              {match.stadium.name}
            </Link>
            {match.stadium.cityName && <>, {match.stadium.cityName}</>}
          </>
        )}
      </p>

      <div className="mt-3 hidden sm:block">
        <ShareButton
          title={`${match.home.shortName ?? match.home.name} x ${match.away.shortName ?? match.away.name}`}
          text={shareText(match)}
        />
      </div>

      <MatchTabs match={match} />
    </Panel>
  );
}

type ApiState = import('../../hooks/useApi').ApiState<MatchDTO>;

/** "Vasco 4 x 1 São Paulo, Brasileirão Série A" (ou "Vasco x São Paulo, ..." antes do jogo). */
export function shareText(m: MatchDTO) {
  const home = m.home.shortName ?? m.home.name;
  const away = m.away.shortName ?? m.away.name;
  const score =
    m.homeScore !== null && m.awayScore !== null && m.status !== 'SCHEDULED'
      ? `${home} ${m.homeScore} x ${m.awayScore} ${away}`
      : `${home} x ${away}`;
  const live = isLive(m.status) ? ' (ao vivo)' : '';
  return `${score}${live}, ${m.competition.name}`;
}

// os valores vão para a URL (?aba=numeros), por isso em português
type Tab = 'lances' | 'numeros' | 'escalacoes';
const TABS: { id: Tab; label: string }[] = [
  { id: 'lances', label: 'Lances' },
  { id: 'numeros', label: 'Números' },
  { id: 'escalacoes', label: 'Escalações' },
];

function MatchTabs({ match }: { match: MatchDTO }) {
  const [tab, setTab] = useQueryState<Tab>('aba', 'lances', ['lances', 'numeros', 'escalacoes']);
  const id = match.id;
  // cada aba só busca seus dados quando é aberta pela primeira vez
  const [opened, setOpened] = useState<Set<Tab>>(() => new Set<Tab>(['lances', tab]));
  const open = (t: Tab) => {
    setTab(t);
    setOpened((prev) => new Set(prev).add(t));
  };

  // Avisos do servidor sobem a versão e fazem cada aba buscar de novo.
  const room = matchRoom(id);
  const eventsV = useLiveVersion(room, ['events:update', 'event:cancelled']);
  const statsV = useLiveVersion(room, ['stats:update']);
  const lineupsV = useLiveVersion(room, ['lineups:update']);
  const events = useApi(`events:${id}:${eventsV}`, (s) => api.matchEvents(id, s));
  const stats = useApi(opened.has('numeros') ? `stats:${id}:${statsV}` : null, (s) =>
    api.matchStatistics(id, s),
  );
  const h2h = useApi(opened.has('numeros') ? `h2h:${id}` : null, (s) => api.headToHead(id, s));
  const lineups = useApi(opened.has('escalacoes') ? `lineups:${id}:${lineupsV}` : null, (s) =>
    api.matchLineups(id, s),
  );
  const notStarted = match.status === 'SCHEDULED' || match.status === 'POSTPONED';
  const emptyMsg = notStarted
    ? 'A partida ainda não começou.'
    : 'Ainda não há detalhes desta partida.';

  return (
    <section className="mt-5">
      <Tabs
        id={`partida-${id}`}
        label="Detalhes da partida"
        items={TABS}
        value={tab}
        onChange={open}
        stretch
        className="mb-4 w-full"
      />

      <TabPanel id={`partida-${id}`} value={tab}>
        {tab === 'lances' && (
          <>
            {events.status === 'error' && <ErrorBox error={events.error} />}
            {events.status === 'loading' && !events.data && <Loading />}
            {events.data?.length === 0 && <Empty>{emptyMsg}</Empty>}
            {!!events.data?.length && (
              <>
                <MatchFlow match={match} events={events.data} />
                <EventTimeline events={events.data} />
              </>
            )}
          </>
        )}
        {tab === 'numeros' && (
          <>
            {stats.status === 'error' && <ErrorBox error={stats.error} />}
            {stats.status === 'loading' && !stats.data && <Loading />}
            {stats.data?.length === 0 && <Empty>{emptyMsg}</Empty>}
            {!!stats.data?.length && (
              <StatBars stats={stats.data} home={match.home} away={match.away} />
            )}
            {h2h.data && <HeadToHead data={h2h.data} home={match.home} away={match.away} />}
          </>
        )}
        {tab === 'escalacoes' && (
          <>
            {lineups.status === 'error' && <ErrorBox error={lineups.error} />}
            {lineups.status === 'loading' && !lineups.data && <Loading />}
            {lineups.data && !lineups.data.home && !lineups.data.away && <Empty>{emptyMsg}</Empty>}
            {lineups.data && (lineups.data.home || lineups.data.away) && (
              <LineupView home={lineups.data.home} away={lineups.data.away} />
            )}
          </>
        )}
      </TabPanel>
    </section>
  );
}
