import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  clubPath,
  competitionPath,
  countryPath,
  playerPath,
  regionPath,
  stadiumPath,
} from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { acronym, Logo } from '../../components/Logo';
import { Panel, SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { FavoritesList } from '../favorites/FavoriteClubs';
import { useFavorites } from '../favorites/favorites';

const itemClass =
  '-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 text-[15px] text-ink transition-colors hover:bg-wash';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <ul>{children}</ul>
    </section>
  );
}

const Tag = ({ children }: { children: ReactNode }) => (
  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-wash text-[11px] font-bold text-muted">
    {children}
  </span>
);

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const result = useApi(q.length >= 2 ? `search:${q}` : null, (s) => api.search(q, s));
  const r = result.data;
  const favorites = useFavorites();
  const total = r
    ? r.clubs.length +
      r.players.length +
      r.stadiums.length +
      r.regions.length +
      r.countries.length +
      r.competitions.length
    : 0;

  return (
    <Panel kicker="Busca" title={q ? `“${q}”` : 'Buscar'} onClose={onClose}>
      {q.length < 2 && <Empty>Digite ao menos 2 letras no campo de busca, lá em cima.</Empty>}
      {q.length < 2 && favorites.list.length > 0 && (
        <section>
          <SectionTitle>Seus clubes</SectionTitle>
          <FavoritesList />
        </section>
      )}
      {result.status === 'error' && <ErrorBox error={result.error} />}
      {result.status === 'loading' && !r && <Loading label="Buscando" />}
      {r && total === 0 && (
        <Empty>Nada encontrado para “{q}”. Tente o nome de um clube ou cidade.</Empty>
      )}

      {r && r.clubs.length > 0 && (
        <Group title="Clubes">
          {r.clubs.map((c) => (
            <li key={c.id}>
              <Link to={clubPath(c.id)} className={itemClass}>
                <ClubCrest club={c} size={28} />
                {c.name}
              </Link>
            </li>
          ))}
        </Group>
      )}
      {r && r.players.length > 0 && (
        <Group title="Jogadores">
          {r.players.map((p) => (
            <li key={p.id}>
              <Link to={playerPath(p.id)} className={itemClass}>
                {p.club ? <ClubCrest club={p.club} size={28} /> : <Tag>J</Tag>}
                <span className="min-w-0">
                  <span className="block truncate">{p.name}</span>
                  {p.club && (
                    <span className="block text-[13px] text-muted">
                      {p.club.shortName ?? p.club.name}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </Group>
      )}
      {r && r.competitions.length > 0 && (
        <Group title="Campeonatos">
          {r.competitions.map((c) => (
            <li key={c.id}>
              <Link to={competitionPath(c.id)} className={itemClass}>
                <Logo src={c.logoUrl} fallback={acronym(c.name)} />
                {c.name}
              </Link>
            </li>
          ))}
        </Group>
      )}
      {r && r.stadiums.length > 0 && (
        <Group title="Estádios">
          {r.stadiums.map((s) => (
            <li key={s.id}>
              <Link to={stadiumPath(s.id)} className={itemClass}>
                {s.clubs[0] ? <ClubCrest club={s.clubs[0]} size={28} /> : <Tag>E</Tag>}
                <span className="min-w-0">
                  <span className="block truncate">{s.name}</span>
                  {s.cityName && <span className="block text-[13px] text-muted">{s.cityName}</span>}
                </span>
              </Link>
            </li>
          ))}
        </Group>
      )}
      {r && r.regions.length > 0 && (
        <Group title="Estados e regiões">
          {r.regions.map((g) => (
            <li key={g.id}>
              <Link to={regionPath(g.id)} className={itemClass}>
                <Tag>{g.code}</Tag>
                {g.name}
              </Link>
            </li>
          ))}
        </Group>
      )}
      {r && r.countries.length > 0 && (
        <Group title="Países">
          {r.countries
            .filter((c) => c.iso2)
            .map((c) => (
              <li key={c.code}>
                <Link to={countryPath(c.iso2!)} className={itemClass}>
                  <Tag>{c.iso2}</Tag>
                  {c.name}
                </Link>
              </li>
            ))}
        </Group>
      )}
    </Panel>
  );
}
