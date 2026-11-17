import { Link } from 'react-router-dom';
import type { PlayerPosition, SquadPlayerDTO } from '@pf/shared';
import { playerPath } from '../../app/routes';
import { SectionTitle } from '../../components/Panel';
import { ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';

const GROUPS: { key: PlayerPosition | null; label: string }[] = [
  { key: 'GK', label: 'Goleiros' },
  { key: 'DF', label: 'Defensores' },
  { key: 'MF', label: 'Meio-campistas' },
  { key: 'FW', label: 'Atacantes' },
  { key: null, label: 'Outros' },
];

function Row({ p }: { p: SquadPlayerDTO }) {
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className="w-8 py-2 pr-2 text-right text-[13px] text-muted tabular">{p.number ?? ''}</td>
      <td className="max-w-0 py-2">
        <Link
          to={playerPath(p.player.id)}
          className="block truncate text-[14.5px] text-ink hover:underline"
        >
          {p.player.name}
        </Link>
      </td>
      <td className="w-9 py-2 text-right text-[14px] text-ink tabular">{p.appearances}</td>
      <td
        className={`w-9 py-2 text-right text-[14px] tabular ${p.goals ? 'font-semibold text-ink' : 'text-faint'}`}
      >
        {p.goals}
      </td>
      <td
        className={`w-9 py-2 text-right text-[14px] tabular ${p.assists ? 'text-ink' : 'text-faint'}`}
      >
        {p.assists}
      </td>
    </tr>
  );
}

/** Elenco usado na temporada mais recente, pelas escalações importadas. */
export function Squad({ clubId }: { clubId: number }) {
  const squad = useApi(`squad:${clubId}`, (s) => api.clubSquad(clubId, s));
  if (squad.status === 'error') return <ErrorBox error={squad.error} />;
  if (!squad.data) return <Loading />;
  const { players, seasonLabel } = squad.data;
  if (!players.length) return null;

  return (
    <section>
      <SectionTitle aside={seasonLabel ? `temporada ${seasonLabel}` : undefined}>
        Elenco
      </SectionTitle>
      <table className="w-full table-fixed">
        <thead>
          <tr className="text-[12px] text-muted">
            <th className="w-8">
              <span className="sr-only">Camisa</span>
            </th>
            <th className="text-left font-medium">
              <span className="sr-only">Jogador</span>
            </th>
            <th className="w-9 text-right font-medium" title="Jogos">
              J
            </th>
            <th className="w-9 text-right font-medium" title="Gols">
              G
            </th>
            <th className="w-9 text-right font-medium" title="Assistências">
              A
            </th>
          </tr>
        </thead>
        {GROUPS.map((g) => {
          const rows = players.filter((p) => p.position === g.key);
          if (!rows.length) return null;
          return (
            <tbody key={g.label}>
              <tr>
                <th
                  colSpan={5}
                  scope="colgroup"
                  className="pb-1 pt-4 text-left text-[13px] font-semibold text-ink"
                >
                  {g.label}
                </th>
              </tr>
              {rows.map((p) => (
                <Row key={p.player.id} p={p} />
              ))}
            </tbody>
          );
        })}
      </table>
      <p className="mt-3 text-[12.5px] text-faint">
        J = jogos em que entrou em campo, G = gols, A = assistências. Só partidas com escalação
        importada.
      </p>
    </section>
  );
}
