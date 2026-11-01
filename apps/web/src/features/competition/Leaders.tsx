import { Link } from 'react-router-dom';
import type { LeaderRowDTO } from '@pf/shared';
import { playerPath } from '../../app/routes';
import { ClubCrest } from '../../components/ClubCrest';
import { usePreloadImages } from '../../components/MediaImage';
import { SectionTitle } from '../../components/Panel';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';

/** Posições com empate: 1, 2, 2, 4... */
export function ranks(values: number[]) {
  return values.map((v, i) => values.indexOf(v) + 1 || i + 1);
}

function LeaderList({
  rows,
  unit,
  priority = false,
}: {
  rows: LeaderRowDTO[];
  unit: [string, string];
  /** Lista do topo da aba: os primeiros escudos não esperam a rolagem. */
  priority?: boolean;
}) {
  const pos = ranks(rows.map((r) => r.value));
  usePreloadImages(
    rows.map((r) => r.club?.logoUrl),
    26,
  );
  return (
    <ol className="divide-y divide-line">
      {rows.map((r, i) => (
        <li key={r.player.id} className="flex items-center gap-3 py-2.5">
          <span className="w-5 text-right text-[13px] text-muted tabular">
            {pos[i] === pos[i - 1] ? '' : pos[i]}
          </span>
          {r.club ? (
            <ClubCrest club={r.club} size={26} priority={priority && i < 5} />
          ) : (
            <span className="h-[26px] w-[26px] rounded-full bg-wash" aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <Link
              to={playerPath(r.player.id)}
              className="block truncate text-[15px] font-medium text-ink hover:underline"
            >
              {r.player.name}
            </Link>
            <span className="block truncate text-[12.5px] text-muted">
              {r.club?.shortName ?? r.club?.name}
              {!!r.penalties && (
                <>
                  {r.club ? ', ' : ''}
                  {r.penalties} de pênalti
                </>
              )}
            </span>
          </span>
          <span className="text-right">
            <span className="text-[20px] font-bold leading-none text-ink tabular wdth-semi">
              {r.value}
            </span>
            <span className="sr-only"> {r.value === 1 ? unit[0] : unit[1]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Artilharia e assistências da temporada: a lista oficial do provedor quando
 * importada; senão, contadas pelos lances das partidas com detalhes.
 */
export function Leaders({ id, season }: { id: number; season: string }) {
  const data = useApi(`leaders:${id}:${season}`, (s) => api.leaders(id, season, s));
  if (data.status === 'error') return <ErrorBox error={data.error} />;
  if (!data.data) return <Loading />;
  const { scorers, assists, source, provider, matchesWithEvents } = data.data;
  const official = source === 'official';
  if (!scorers.length && !assists.length) {
    return (
      <Empty>
        Ainda não há lances importados nesta temporada. A artilharia aparece quando as partidas têm
        detalhes (gols e assistências).
      </Empty>
    );
  }
  return (
    <div>
      {!official && (
        <p className="mb-3 rounded-xl bg-wash px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
          Contados só nas {matchesWithEvents ?? 0}{' '}
          {matchesWithEvents === 1 ? 'partida' : 'partidas'} com detalhes importados: os números da
          temporada inteira são maiores.
        </p>
      )}
      <SectionTitle aside="gols">Artilharia</SectionTitle>
      {scorers.length ? (
        <LeaderList rows={scorers} unit={['gol', 'gols']} priority />
      ) : (
        <Empty>Sem gols.</Empty>
      )}
      <SectionTitle aside="passes para gol">Assistências</SectionTitle>
      {assists.length ? (
        <LeaderList rows={assists} unit={['assistência', 'assistências']} />
      ) : (
        <Empty>Sem assistências registradas.</Empty>
      )}
      <p className="mt-4 text-[12.5px] leading-relaxed text-faint">
        {official ? (
          <>
            Temporada inteira. Fonte: <span translate="no">{provider ?? 'provedor'}</span>.
          </>
        ) : (
          'Gols contra e lances anulados ficam de fora.'
        )}
      </p>
    </div>
  );
}
