import { Link } from 'react-router-dom';
import type { ClubSummaryDTO, KnockoutTieDTO } from '@pf/shared';
import { clubPath, matchPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { usePreloadImages } from '../../components/MediaImage';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { formatKickoff } from '../../utils/format';
import { StandingsTable, ZoneLegend } from './StandingsTable';

function useStages(id: number, season: string) {
  return useApi(`stages:${id}:${season}`, (s) => api.stages(id, season, s));
}

/** Tabelas dos grupos, uma depois da outra, com a legenda e a nota uma vez só. */
export function CupGroups({ id, season }: { id: number; season: string }) {
  const stages = useStages(id, season);
  if (stages.status === 'error') return <ErrorBox error={stages.error} />;
  if (!stages.data) return <Loading />;
  const { groups, groupZones, tiebreakNote } = stages.data;
  if (!groups.length) return <Empty>Sem fase de grupos importada nesta temporada.</Empty>;
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <StandingsTable
          key={g.name}
          caption={g.name}
          compact
          data={{ rows: g.rows, zones: groupZones }}
        />
      ))}
      <div>
        <ZoneLegend zones={groupZones} />
        <p className="mt-3 text-[12.5px] leading-relaxed text-faint">
          Tabelas calculadas com as partidas importadas. {tiebreakNote}
          {groups.some((g) => g.provisional) &&
            ' Os nomes oficiais dos grupos ainda não foram importados: a numeração segue a ordem do primeiro jogo.'}
        </p>
      </div>
    </div>
  );
}

/** Mata-mata: cada fase com os confrontos, agregado e quem passou. */
export function CupKnockout({ id, season }: { id: number; season: string }) {
  const stages = useStages(id, season);
  usePreloadImages(
    (stages.data?.knockout ?? []).flatMap((r) =>
      r.ties.flatMap((t) => [t.teamA.logoUrl, t.teamB.logoUrl]),
    ),
    24,
  );
  if (stages.status === 'error') return <ErrorBox error={stages.error} />;
  if (!stages.data) return <Loading />;
  const rounds = stages.data.knockout;
  if (!rounds.length) return <Empty>Sem jogos de mata-mata importados nesta temporada.</Empty>;
  return (
    <div className="space-y-6">
      {rounds.map((r) => (
        <section key={r.round} aria-labelledby={`fase-${slug(r.round)}`}>
          <h3
            id={`fase-${slug(r.round)}`}
            className="mb-2 text-[15px] font-semibold text-ink wdth-semi"
          >
            {r.round}
          </h3>
          <ul className="space-y-2">
            {r.ties.map((t) => (
              <li key={`${t.teamA.id}-${t.teamB.id}`}>
                <TieCard tie={t} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-[12.5px] leading-relaxed text-faint">{stages.data.knockoutNote}</p>
    </div>
  );
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[^\w]+/g, '-')
    .toLowerCase();

function TieCard({ tie }: { tie: KnockoutTieDTO }) {
  const single = tie.legs.length === 1;
  const decided = tie.winnerId !== null;
  const side = (club: ClubSummaryDTO, goals: number | null, pens: number | null) => {
    const won = tie.winnerId === club.id;
    const out = decided && !won;
    return (
      <div className="flex items-center gap-2.5">
        <ClubCrest club={club} size={24} />
        <Link
          to={clubPath(club.id)}
          className={`min-w-0 flex-1 truncate text-[15px] hover:underline ${
            won ? 'font-semibold text-ink' : out ? 'text-muted' : 'text-ink'
          }`}
        >
          {club.shortName ?? club.name}
        </Link>
        {won && <span className="sr-only">classificado</span>}
        <span className="flex items-baseline gap-1 tabular">
          {pens !== null && <span className="text-[12.5px] text-muted">({pens})</span>}
          <span
            className={`min-w-[1.5rem] text-right text-[17px] font-bold wdth-semi ${won ? 'text-ink' : 'text-muted'}`}
          >
            {goals ?? '–'}
          </span>
        </span>
      </div>
    );
  };
  return (
    <div className="rounded-xl border border-line bg-card px-3.5 py-3">
      <div className="space-y-1.5">
        {side(tie.teamA, tie.aggregate?.[0] ?? null, tie.penalties?.[0] ?? null)}
        {side(tie.teamB, tie.aggregate?.[1] ?? null, tie.penalties?.[1] ?? null)}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-2 text-[13px] text-muted">
        {tie.legs.map((leg, i) => {
          const done = leg.homeScore !== null && leg.status !== 'SCHEDULED';
          return (
            <li key={leg.id}>
              <Link
                to={matchPath(leg.id)}
                className="rounded underline decoration-line underline-offset-2 hover:text-ink hover:decoration-pin focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin"
              >
                {single ? 'Jogo único' : tie.series ? `Jogo ${i + 1}` : i === 0 ? 'Ida' : 'Volta'}:{' '}
                <span className="tabular">
                  {done
                    ? `${leg.home.shortName ?? leg.home.name} ${leg.homeScore} x ${leg.awayScore}`
                    : formatKickoff(leg.scheduledAtUtc).date}
                </span>
              </Link>
            </li>
          );
        })}
        {!decided && tie.aggregate && <li className="text-faint">em andamento</li>}
      </ul>
      {(tie.series || tie.decidedBy) && (
        <p className="mt-1.5 text-[12.5px] text-muted">
          {tie.series
            ? 'Série melhor de 3: o placar grande conta jogos vencidos.'
            : tie.decidedBy === 'away'
              ? 'Empate: passa o visitante.'
              : 'Empate no agregado: passa quem fez a melhor campanha.'}
        </p>
      )}
    </div>
  );
}
