import { Link } from 'react-router-dom';
import { competitionPath, countryPath, regionPath } from '../../app/routes';
import { useDisplay } from '../../app/display';
import { ChevronRight } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { Panel, SectionTitle } from '../../components/Panel';
import { ThemePicker } from '../../components/ThemePicker';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';

const cardClass =
  'group flex items-center justify-between rounded-xl border border-line px-4 py-3 text-[15px] text-ink transition-colors hover:border-ink/30 hover:bg-wash';

/** Início sem 3D: o mesmo conteúdo, navegado em listas. */
export function LiteHome() {
  const { webgl, setLite } = useDisplay();
  const competitions = useApi('competitions', (s) => api.competitions(s));

  return (
    <Panel kicker="Modo leve" title="Planet Football">
      <p className="mb-5 text-[14.5px] leading-relaxed text-muted">
        {webgl
          ? 'O planeta 3D está desligado para economizar bateria e dados.'
          : 'Este navegador não consegue exibir o planeta 3D. Todo o conteúdo continua aqui, em listas.'}
      </p>

      <ul className="space-y-2">
        <li>
          <Link to="/agenda" className={cardClass}>
            <span className="flex items-center gap-2 font-medium">
              <span className="h-2 w-2 rounded-full bg-pin" aria-hidden />
              Jogos e ao vivo
            </span>
            <ChevronRight className="text-faint" />
          </Link>
        </li>
        <li>
          <Link to={countryPath('BR')} className={cardClass}>
            <span className="font-medium">Explorar o Brasil por estado</span>
            <ChevronRight className="text-faint" />
          </Link>
        </li>
      </ul>

      {!!competitions.data?.length && (
        <>
          <SectionTitle>Campeonatos</SectionTitle>
          <ul className="space-y-2">
            {competitions.data.map((c) => (
              <li key={c.id}>
                <Link to={competitionPath(c.id)} className={cardClass}>
                  <span className="flex items-center gap-3 font-medium">
                    <Logo src={c.logoUrl} fallback={acronym(c.name)} size={24} />
                    {c.name}
                  </span>
                  <ChevronRight className="text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {webgl && (
        <button
          type="button"
          onClick={() => setLite(false)}
          className="mt-6 w-full rounded-lg bg-ink px-4 py-2.5 text-[14.5px] font-semibold text-card hover:bg-ink/90"
        >
          Ativar o planeta 3D
        </button>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <span className="text-[13.5px] text-muted" aria-hidden>
          Tema
        </span>
        <ThemePicker />
      </div>
    </Panel>
  );
}

/** Estados do país, os que têm estádios primeiro. */
export function LiteCountryPanel({
  iso2,
  name,
  onClose,
}: {
  iso2: string;
  name: string;
  onClose: () => void;
}) {
  const regions = useApi(`regions:${iso2}`, (s) => api.regions(iso2, s));
  const sorted = [...(regions.data ?? [])].sort(
    (a, b) => b.stadiumCount - a.stadiumCount || a.name.localeCompare(b.name, 'pt-BR'),
  );

  return (
    <Panel kicker="Estados" title={name} onClose={onClose} closeLabel="Voltar ao início">
      {regions.status === 'error' && <ErrorBox error={regions.error} />}
      {regions.status === 'loading' && !regions.data && <Loading />}
      {regions.data?.length === 0 && <Empty>Sem divisões cadastradas para este país.</Empty>}
      <ul className="divide-y divide-line">
        {sorted.map((r) => (
          <li key={r.id}>
            <Link
              to={regionPath(r.id)}
              className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] transition-colors hover:bg-wash ${r.stadiumCount ? 'text-ink' : 'text-muted'}`}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-wash text-[11px] font-bold text-muted">
                {r.code}
              </span>
              <span className="flex-1">{r.name}</span>
              {r.stadiumCount > 0 && (
                <span className="text-[13px] text-muted">
                  {r.stadiumCount} {r.stadiumCount === 1 ? 'estádio' : 'estádios'}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
