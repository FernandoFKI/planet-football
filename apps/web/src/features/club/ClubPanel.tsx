import { Link } from 'react-router-dom';
import type { ClubDetailDTO } from '@pf/shared';
import { stadiumPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { ChevronRight } from '../../components/icons';
import { MatchList } from '../../components/MatchRow';
import { Panel, SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import type { ApiState } from '../../hooks/useApi';
import { FollowButton } from '../favorites/FavoriteClubs';
import { ClubCampaign } from './ClubCampaign';
import { Squad } from './Squad';

export function ClubPanel({
  state,
  onClose,
}: {
  state: ApiState<ClubDetailDTO>;
  onClose: () => void;
}) {
  if (state.status === 'error') {
    return (
      <Panel kicker="Clube" onClose={onClose}>
        <ErrorBox error={state.error} />
      </Panel>
    );
  }
  const club = state.data;
  if (!club) {
    return (
      <Panel kicker="Clube" onClose={onClose}>
        <Loading />
      </Panel>
    );
  }

  // últimos resultados do ponto de vista do clube
  const form = club.recentMatches
    .filter((m) => m.status === 'FINISHED' && m.homeScore !== null)
    .slice(0, 5)
    .map((m) => {
      const mine = m.home.id === club.id ? m.homeScore! : m.awayScore!;
      const theirs = m.home.id === club.id ? m.awayScore! : m.homeScore!;
      return mine > theirs ? 'V' : mine === theirs ? 'E' : 'D';
    })
    .reverse(); // do mais antigo ao mais recente, como na tabela

  return (
    <Panel
      kicker={[club.cityName, club.country.name].filter(Boolean).join(', ')}
      onClose={onClose}
      closeLabel="Voltar"
      label={`Clube ${club.name}`}
    >
      <div className="mb-1 flex items-center gap-4">
        <ClubCrest club={club} size={60} priority />
        <div className="min-w-0">
          <h2 className="text-[26px] font-semibold leading-tight text-ink wdth-semi">
            {club.name}
          </h2>
          {form.length > 0 && (
            <p className="mt-1 flex items-center gap-1 text-[12.5px] text-muted">
              Últimos jogos
              {form.map((f, i) => (
                <span
                  key={i}
                  className={`ml-0.5 flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                    f === 'V'
                      ? 'bg-[#DDEFE2] text-[#24704A]'
                      : f === 'D'
                        ? 'bg-pin-soft text-pin'
                        : 'bg-wash text-muted'
                  }`}
                >
                  {f}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      <div className="mt-4">
        <FollowButton club={club} />
      </div>

      {club.campaign && (
        <>
          <SectionTitle>Campanha</SectionTitle>
          <ClubCampaign campaign={club.campaign} />
        </>
      )}

      {club.stadiums.length > 0 && (
        <>
          <SectionTitle>Estádio</SectionTitle>
          <ul className="divide-y divide-line">
            {club.stadiums.map((s) => (
              <li key={s.id}>
                <Link
                  to={stadiumPath(s.id)}
                  className="group -mx-2 flex items-center justify-between rounded-lg px-2 py-2.5 hover:bg-wash"
                >
                  <span>
                    <span className="block text-[15.5px] font-semibold text-ink wdth-semi">
                      {s.name}
                    </span>
                    {s.cityName && <span className="text-[13px] text-muted">{s.cityName}</span>}
                  </span>
                  <ChevronRight className="text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>Últimas partidas</SectionTitle>
      {club.recentMatches.length === 0 && <Empty>Nenhuma partida registrada.</Empty>}
      <MatchList matches={club.recentMatches} />

      <Squad clubId={club.id} />
    </Panel>
  );
}
