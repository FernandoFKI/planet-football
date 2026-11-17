import { Link, useSearchParams } from 'react-router-dom';
import { competitionPath } from '../../app/routes';
import { MatchList } from '../../components/MatchRow';
import { BackIcon, ChevronRight } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { Panel } from '../../components/Panel';
import { TabPanel, Tabs, useQueryState } from '../../components/Tabs';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Leaders } from './Leaders';
import { StandingsTable } from './StandingsTable';

// valores em português: vão para a URL (?aba=artilharia&temporada=2024&rodada=...)
type Tab = 'tabela' | 'rodadas' | 'artilharia';
const TAB_IDS = ['tabela', 'rodadas', 'artilharia'] as const;

function Rounds({ id, season }: { id: number; season: string }) {
  const rounds = useApi(`rounds:${id}:${season}`, (s) => api.rounds(id, season, s));
  const [round, setRound] = useQueryState<string>('rodada', '');
  const current =
    (round && rounds.data?.rounds.includes(round) ? round : null) ?? rounds.data?.current ?? null;
  const matches = useApi(current ? `round:${id}:${season}:${current}` : null, (s) =>
    api.competitionMatches(id, season, current!, s),
  );

  if (rounds.status === 'error') return <ErrorBox error={rounds.error} />;
  if (!rounds.data) return <Loading />;
  if (!rounds.data.rounds.length) return <Empty>Sem rodadas importadas nesta temporada.</Empty>;

  const list = rounds.data.rounds;
  const i = current ? list.indexOf(current) : -1;
  const step = (d: number) => setRound(list[Math.min(list.length - 1, Math.max(0, i + d))]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => step(-1)}
          disabled={i <= 0}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink hover:border-ink/30 disabled:opacity-30"
          aria-label="Rodada anterior"
        >
          <BackIcon />
        </button>
        <label className="flex-1">
          <span className="sr-only">Rodada</span>
          <select
            value={current ?? ''}
            onChange={(e) => setRound(e.target.value)}
            className="w-full appearance-none rounded-lg bg-wash px-3 py-2 text-center text-[16px] font-semibold text-ink wdth-semi focus:outline-none focus-visible:ring-2 focus-visible:ring-pin"
          >
            {list.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => step(1)}
          disabled={i >= list.length - 1}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink hover:border-ink/30 disabled:opacity-30"
          aria-label="Próxima rodada"
        >
          <ChevronRight />
        </button>
      </div>
      {matches.status === 'error' && <ErrorBox error={matches.error} />}
      {matches.status === 'loading' && !matches.data && <Loading />}
      {!!matches.data?.length && <MatchList matches={matches.data} />}
    </div>
  );
}

export function CompetitionPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const competition = useApi(`competition:${id}`, (s) => api.competition(id, s));
  const [tab, setTab] = useQueryState<Tab>('aba', 'tabela', TAB_IDS);
  const [params, setParams] = useSearchParams();
  const c = competition.data;
  const asked = params.get('temporada');
  const chosen = (asked && c?.seasons.includes(asked) ? asked : null) ?? c?.currentSeason ?? null;
  const setSeason = (season: string) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set('temporada', season);
        p.delete('rodada'); // outra temporada, outras rodadas
        return p;
      },
      { replace: true },
    );
  const standings = useApi(
    c && chosen && tab === 'tabela' ? `standings:${id}:${chosen}` : null,
    (s) => api.standings(id, chosen!, s),
  );

  if (competition.status === 'error') {
    return (
      <Panel kicker="Competição" onClose={onClose}>
        <ErrorBox error={competition.error} />
      </Panel>
    );
  }
  if (!c) {
    return (
      <Panel kicker="Competição" onClose={onClose}>
        <Loading />
      </Panel>
    );
  }

  return (
    <Panel
      kicker={c.country?.name ?? 'Competição'}
      onClose={onClose}
      closeLabel="Voltar"
      label={c.name}
    >
      <div className="mb-5 flex items-center gap-3">
        <Logo src={c.logoUrl} fallback={acronym(c.name)} size={48} priority />
        <h2 className="text-[26px] font-semibold leading-tight text-ink wdth-semi">{c.name}</h2>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <Tabs
          id={`competicao-${id}`}
          label="Seções"
          items={[
            { id: 'tabela', label: 'Classificação' },
            { id: 'rodadas', label: 'Rodadas' },
            { id: 'artilharia', label: 'Artilharia' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {c.seasons.length > 1 && (
          <label>
            <span className="sr-only">Temporada</span>
            <select
              value={chosen ?? ''}
              onChange={(e) => setSeason(e.target.value)}
              className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-[14px] text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-pin"
            >
              {c.seasons.map((s) => (
                <option key={s} value={s}>
                  {c.seasonLabels[s] ?? s}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!chosen && <Empty>Esta competição ainda não tem partidas importadas.</Empty>}
      {chosen && (
        <TabPanel id={`competicao-${id}`} value={tab}>
          {tab === 'tabela' && (
            <>
              {standings.status === 'error' && <ErrorBox error={standings.error} />}
              {standings.status === 'loading' && !standings.data && <Loading />}
              {standings.data && <StandingsTable data={standings.data} />}
            </>
          )}
          {tab === 'rodadas' && <Rounds id={id} season={chosen} />}
          {tab === 'artilharia' && <Leaders id={id} season={chosen} />}
        </TabPanel>
      )}
    </Panel>
  );
}

export function CompetitionsPanel({ onClose }: { onClose: () => void }) {
  const list = useApi('competitions', (s) => api.competitions(s));
  return (
    <Panel kicker="Tabelas" title="Campeonatos" onClose={onClose}>
      {list.status === 'error' && <ErrorBox error={list.error} />}
      {list.status === 'loading' && !list.data && <Loading />}
      {list.data?.length === 0 && (
        <Empty>
          Ainda não há campeonatos por aqui. Assim que uma temporada for importada, as tabelas
          aparecem nesta lista.
        </Empty>
      )}
      <ul className="divide-y divide-line">
        {list.data?.map((c) => (
          <li key={c.id}>
            <Link
              to={competitionPath(c.id)}
              className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-wash"
            >
              <Logo src={c.logoUrl} fallback={acronym(c.name)} size={36} />
              <span className="flex-1">
                <span className="block text-[16px] font-semibold text-ink wdth-semi">{c.name}</span>
                <span className="text-[13px] text-muted">{c.matchCount} partidas importadas</span>
              </span>
              <ChevronRight className="text-faint transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
