import { Link } from 'react-router-dom';
import { LIVE_ROOM } from '@pf/shared';
import { competitionPath, countryPath, minigamesPath, regionPath } from '../../app/routes';
import { useDisplay } from '../../app/display';
import { MINIGAMES_ON } from '../../app/features';
import { ChevronRight, Globe3dIcon } from '../../components/icons';
import { acronym, Logo } from '../../components/Logo';
import { Panel, SectionTitle } from '../../components/Panel';
import { ThemePicker } from '../../components/ThemePicker';
import { Empty, ErrorBox, Loading } from '../../components/States';
import { FavoritesShortcut } from '../favorites/FavoriteClubs';
import { useApi } from '../../hooks/useApi';
import { useLiveVersion } from '../../hooks/useLive';
import { regionNoun } from './regionSources';
import { api } from '../../services/api';

const cardClass =
  'group flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-[15px] text-ink transition-colors hover:border-ink/30 hover:bg-wash';

/**
 * Botão "Ver no globo": liga o 3D e fica na mesma página (o globo voa até o
 * lugar). A escolha fica salva, como a de "Ver sem o 3D".
 */
export function SeeOnGlobe({ className = '' }: { className?: string }) {
  const { webgl, lite, setLite } = useDisplay();
  if (!webgl || !lite) return null;
  return (
    <button
      type="button"
      onClick={() => setLite(false)}
      className={`flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-3 text-[15px] font-semibold text-card transition-colors hover:bg-ink/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pin focus-visible:ring-offset-2 focus-visible:ring-offset-card ${className}`}
    >
      <Globe3dIcon width={18} height={18} />
      Ver no globo
    </button>
  );
}

/** Início sem 3D (padrão no celular): o mesmo conteúdo, navegado em listas. */
export function LiteHome() {
  const { webgl } = useDisplay();
  const competitions = useApi('competitions', (s) => api.competitions(s));
  const countries = useApi('countries-with-stadiums', (s) => api.countriesWithStadiums(s));
  const liveVersion = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const live = useApi(`lite-live:${liveVersion}`, (s) => api.live(s));
  const liveCount = live.data?.length ?? 0;

  return (
    <Panel label="Início">
      <div className="flex items-center gap-4">
        <div className="pf-planet h-[4.5rem] w-[4.5rem] shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-[12.5px] text-muted">Modo leve</p>
          <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.01em] text-ink wdth-semi [text-wrap:balance]">
            O futebol do planeta, em listas
          </h2>
        </div>
      </div>
      <p className="mb-4 mt-3 text-[14.5px] leading-relaxed text-muted">
        {webgl
          ? 'O globo 3D fica desligado no celular para poupar bateria e dados. Ligue quando quiser.'
          : 'Este navegador não consegue exibir o globo 3D. Todo o conteúdo continua aqui, em listas.'}
      </p>
      <SeeOnGlobe />
      <div className="mt-4 empty:hidden">
        <FavoritesShortcut />
      </div>

      <SectionTitle>Agora</SectionTitle>
      <ul className="space-y-2">
        <li>
          <Link to={liveCount ? '/live' : '/agenda'} className={cardClass}>
            <span className="flex items-center gap-2 font-medium">
              <span
                className={`h-2 w-2 rounded-full ${liveCount ? 'bg-pin' : 'bg-faint'}`}
                aria-hidden
              />
              {liveCount
                ? `${liveCount} ${liveCount === 1 ? 'jogo' : 'jogos'} ao vivo`
                : 'Jogos e ao vivo'}
            </span>
            <ChevronRight className="text-faint" />
          </Link>
        </li>
        {MINIGAMES_ON && (
          <li>
            <Link to={minigamesPath()} className={cardClass}>
              <span>
                <span className="block font-medium">Minijogos</span>
                <span className="text-[13px] text-muted">Placar exato, estádios e sorteio</span>
              </span>
              <ChevronRight className="text-faint" />
            </Link>
          </li>
        )}
      </ul>

      {!!countries.data?.length && (
        <>
          <SectionTitle>Explorar por país</SectionTitle>
          <ul className="divide-y divide-line">
            {countries.data.map((c) => (
              <li key={c.code}>
                <Link
                  to={countryPath(c.iso2 ?? c.code)}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] text-ink transition-colors hover:bg-wash"
                >
                  <span className="flex h-7 w-9 items-center justify-center rounded-md bg-wash text-[11px] font-bold text-muted">
                    {c.code}
                  </span>
                  <span className="flex-1 font-medium">{c.name}</span>
                  <span className="text-[13px] text-muted">
                    {c.stadiumCount} {c.stadiumCount === 1 ? 'estádio' : 'estádios'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {!!competitions.data?.length && (
        <>
          <SectionTitle>Campeonatos</SectionTitle>
          <ul className="space-y-2">
            {competitions.data.map((c) => (
              <li key={c.id}>
                <Link to={competitionPath(c.id)} className={cardClass}>
                  <span className="flex min-w-0 items-center gap-3 font-medium">
                    <Logo src={c.logoUrl} fallback={acronym(c.name)} size={24} />
                    <span className="truncate">{c.name}</span>
                  </span>
                  <ChevronRight className="shrink-0 text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        </>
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

/** Estados (ou regiões, províncias...) do país, os que têm estádios primeiro. */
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
    <Panel
      kicker={capitalize(regionNoun(iso2, true))}
      title={name}
      onClose={onClose}
      closeLabel="Voltar ao início"
    >
      {regions.status === 'error' && <ErrorBox error={regions.error} />}
      {regions.status === 'loading' && !regions.data && <Loading />}
      <SeeOnGlobe className="mb-4" />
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

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
