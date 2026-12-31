import { Link } from 'react-router-dom';
import { stadiumPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { ChevronRight } from '../../components/icons';
import { Panel } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { formatCapacity } from '../../utils/format';
import { SeeOnGlobe } from './LitePanels';

/** Estádios do estado: o caminho em lista até a partida. */
export function RegionPanel({ regionId, name }: { regionId: string; name: string }) {
  const stadiums = useApi(`region-stadiums:${regionId}`, (s) => api.regionStadiums(regionId, s));
  const count = stadiums.data?.length ?? 0;

  return (
    <Panel kicker={`Estádios, ${name}`}>
      <SeeOnGlobe className="mb-3" />
      {stadiums.status === 'error' && <ErrorBox error={stadiums.error} />}
      {stadiums.status === 'loading' && !stadiums.data && <Loading />}
      {stadiums.data && count === 0 && (
        <Empty>Nenhum estádio de {name} nas partidas importadas até agora.</Empty>
      )}
      <ul className="-mt-1 divide-y divide-line">
        {stadiums.data?.map((s) => (
          <li key={s.id}>
            <Link
              to={stadiumPath(s.id)}
              className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-wash"
            >
              <span className="flex -space-x-1.5">
                {s.clubs.slice(0, 2).map((c) => (
                  <ClubCrest key={c.id} club={c} size={30} />
                ))}
                {!s.clubs.length && (
                  <span className="h-[30px] w-[30px] rounded-full bg-wash" aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-ink wdth-semi">
                  {s.name}
                </span>
                <span className="block truncate text-[13px] text-muted">
                  {[s.cityName, formatCapacity(s.capacity)].filter(Boolean).join(', ')}
                </span>
              </span>
              <ChevronRight className="text-faint transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
