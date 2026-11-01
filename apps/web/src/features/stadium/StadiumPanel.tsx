import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import type { StadiumDTO } from '@pf/shared';
import { useDisplay } from '../../app/display';
import { clubPath, stadium3dPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { MatchList } from '../../components/MatchRow';
import { Panel, SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi, type ApiState } from '../../hooks/useApi';
import { api } from '../../services/api';
import { formatCapacity, placeLabel } from '../../utils/format';

// O 3D do estádio só é baixado quando um estádio é aberto.
const StadiumPreview = lazy(() => import('../../scenes/stadium/StadiumPreview'));

interface StadiumPanelProps {
  id: number;
  state: ApiState<StadiumDTO>;
  onClose: () => void;
}

function PreviewSlot() {
  return <div className="-mx-5 mb-5 h-52 animate-pulse bg-wash sm:-mx-6" aria-hidden />;
}

export function StadiumPanel({ id, state, onClose }: StadiumPanelProps) {
  const { lite } = useDisplay();
  const matches = useApi(`stadium-matches:${id}`, (s) => api.stadiumMatches(id, s));
  const stadium = state.data;

  if (state.status === 'error') {
    return (
      <Panel kicker="Estádio" onClose={onClose}>
        <ErrorBox error={state.error} />
      </Panel>
    );
  }
  if (!stadium) {
    return (
      <Panel kicker="Estádio" onClose={onClose}>
        <Loading />
      </Panel>
    );
  }

  const place = placeLabel(stadium.cityName, stadium.regionName);

  return (
    <Panel
      kicker={place || 'Estádio'}
      title={stadium.name}
      onClose={onClose}
      closeLabel="Voltar ao estado"
    >
      {!lite && (
        <Suspense fallback={<PreviewSlot />}>
          <StadiumPreview stadium={stadium} expandTo={stadium3dPath(stadium.id)} />
        </Suspense>
      )}

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-wash px-3.5 py-3">
          <dt className="text-[12.5px] text-muted">Capacidade</dt>
          <dd className="mt-0.5 text-[17px] font-semibold text-ink tabular wdth-semi">
            {formatCapacity(stadium.capacity)?.replace(' lugares', '') ?? '—'}
          </dd>
        </div>
        <div className="rounded-xl bg-wash px-3.5 py-3">
          <dt className="text-[12.5px] text-muted">Partidas registradas</dt>
          <dd className="mt-0.5 text-[17px] font-semibold text-ink tabular wdth-semi">
            {matches.data?.length ?? '…'}
          </dd>
        </div>
      </dl>

      {stadium.clubs.length > 0 && (
        <>
          <SectionTitle>Clube da casa</SectionTitle>
          <ul className="flex flex-wrap gap-2">
            {stadium.clubs.map((c) => (
              <li key={c.id}>
                <Link
                  to={clubPath(c.id)}
                  className="flex items-center gap-2 rounded-lg border border-line py-1.5 pl-1.5 pr-3 text-[14.5px] font-medium text-ink transition-colors hover:border-ink/30"
                >
                  <ClubCrest club={c} size={24} />
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>Partidas</SectionTitle>
      {matches.status === 'error' && <ErrorBox error={matches.error} />}
      {matches.status !== 'error' && !matches.data && <Loading />}
      {matches.data?.length === 0 && <Empty>Nenhuma partida registrada neste estádio.</Empty>}
      {!!matches.data?.length && <MatchList matches={matches.data} />}
    </Panel>
  );
}
