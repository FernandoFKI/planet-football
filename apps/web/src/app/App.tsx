import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LIVE_ROOM, matchRoom, type MatchSummaryDTO, type StadiumSummaryDTO } from '@pf/shared';
import type { CameraTarget } from '../scenes/globe/CameraRig';
import { groupFocus } from '../utils/geo';
import { LiteCountryPanel, LiteHome } from '../features/explore/LitePanels';
import { useDisplay } from './display';
import { Notice } from '../components/Notice';
import { FavoritesShortcut } from '../features/favorites/FavoriteClubs';

// Three.js e o globo ficam num pacote separado, baixado só quando o 3D está ligado.
const GlobeScene = lazy(() => import('../scenes/globe/GlobeScene'));
const StadiumViewer = lazy(() => import('../scenes/stadium/StadiumViewer'));
import { ExploreOverlay, type Crumb } from '../features/explore/ExploreOverlay';
import { RegionPanel } from '../features/explore/RegionPanel';
// Mapa (topojson + d3) também sob demanda: no modo leve nada disso é baixado.
import type { Country, World } from '../features/explore/countries';
import type { Region, RegionSet } from '../features/explore/regions';
import { hasRegions, regionArticle, regionNoun } from '../features/explore/regionSources';
import { StadiumPanel } from '../features/stadium/StadiumPanel';
import { MatchPanel } from '../features/match/MatchPanel';
import { ClubPanel } from '../features/club/ClubPanel';
import { PlayerPanel } from '../features/player/PlayerPanel';
import { LivePanel } from '../features/live/LivePanel';
import { AgendaPanel } from '../features/agenda/AgendaPanel';
import { SearchPanel } from '../features/search/SearchPanel';
import { GoalCelebration } from '../features/live/GoalCelebration';
import { CompetitionPanel, CompetitionsPanel } from '../features/competition/CompetitionPanel';
import { GAMES, MinigamesPanel } from '../features/minigames/MinigamesPanel';
import { BottomNav } from '../components/BottomNav';
import { HomeLegend } from '../features/explore/HomeLegend';
import { useLiveVersion } from '../hooks/useLive';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { countryName } from '../utils/format';
import {
  countryOfRegion,
  countryPath,
  matchPath,
  parseAppPath,
  regionPath,
  stadiumPath,
} from './routes';

type Hover = { country: Country | null; region: Region | null };

/** Distância de "extensão" usada para aproximar a câmera de um ponto (estádio). */
const POINT_EXTENT = 3;

const NO_COUNTRIES: string[] = [];

export function App() {
  const display = useDisplay();
  const { pathname } = useLocation();
  const [notice, setNotice] = useState<string | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);
  const navigate = useNavigate();
  const route = useMemo(() => parseAppPath(pathname), [pathname]);

  const [world, setWorld] = useState<World | null>(null);
  const countries = useMemo(() => world?.countries ?? [], [world]);
  const [regionsOf, setRegionsOf] = useState<{ iso2: string; set: RegionSet } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<Hover>({ country: null, region: null });
  // o planeta gira sozinho na tela inicial, a menos que a pessoa prefira menos movimento
  const [spin, setSpin] = useState(!display.reducedMotion);
  const [competitionName, setCompetitionName] = useState<{
    id: number;
    name: string;
    /** Continentais: países dos clubes, destacados no globo. */
    countries: string[];
  } | null>(null);
  const onCompetitionName = useCallback(
    (id: number, name: string, countries: string[] = []) =>
      setCompetitionName({ id, name, countries }),
    [],
  );

  // O mapa do mundo só interessa ao globo. No modo leve os nomes vêm do Intl e da API.
  const needsMap = !display.lite;
  useEffect(() => {
    if (!needsMap || world) return;
    let cancelled = false;
    import('../features/explore/countries')
      .then((m) => m.loadWorld())
      .then((w) => !cancelled && setWorld(w))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [needsMap, world]);

  // ---------- dados da página (estádio, partida, clube) ----------

  const entityId = 'id' in route ? route.id : 0;
  const onStadium = route.page === 'stadium' || route.page === 'stadium3d';
  const stadium = useApi(onStadium ? `stadium:${entityId}` : null, (s) => api.stadium(entityId, s));
  // A partida aberta é buscada de novo a cada aviso do servidor (gol, minuto, status).
  const matchVersion = useLiveVersion(route.page === 'match' ? matchRoom(entityId) : null, [
    'score:update',
    'status:update',
  ]);
  const match = useApi(route.page === 'match' ? `match:${entityId}:${matchVersion}` : null, (s) =>
    api.match(entityId, s),
  );
  // Partidas ao vivo, para os pontos pulsando no globo.
  const liveVersion = useLiveVersion(LIVE_ROOM, ['score:update', 'status:update']);
  const liveMatches = useApi(`live-globe:${liveVersion}`, (s) => api.live(s));
  const club = useApi(route.page === 'club' ? `club:${entityId}` : null, (s) =>
    api.club(entityId, s),
  );
  const player = useApi(route.page === 'player' ? `player:${entityId}` : null, (s) =>
    api.player(entityId, s),
  );

  // ---------- onde o globo deve estar ----------

  // Enquanto o estádio, a partida ou o clube carrega, o globo fica onde está:
  // sem isso a câmera voltaria ao planeta por um instante e depois mergulharia de novo.
  const entityLoading =
    (onStadium && !stadium.data && stadium.status !== 'error') ||
    (route.page === 'match' && !match.data && match.status !== 'error') ||
    (route.page === 'club' && !club.data && club.status !== 'error');
  const heldGeo = useRef<{ countryCode: string | null; regionId: string | null }>({
    countryCode: null,
    regionId: null,
  });
  const heldFocus = useRef<CameraTarget | null>(null);

  const freshGeo = useMemo(() => {
    if (route.page === 'explore') {
      return {
        countryCode: route.level === 'planet' ? null : route.countryCode,
        regionId: route.level === 'region' ? route.regionId : null,
      };
    }
    let regionId: string | null = null;
    let countryCode: string | null = null;
    if (onStadium) {
      regionId = stadium.data?.regionId ?? null;
      countryCode = stadium.data?.countryCode ?? null;
    }
    if (route.page === 'match') {
      regionId = match.data?.stadium?.regionId ?? null;
      countryCode = match.data?.stadium?.countryCode ?? null;
    }
    if (route.page === 'club') {
      regionId = club.data?.stadiums[0]?.regionId ?? null;
      countryCode = club.data?.country.code ?? null;
    }
    return { countryCode: regionId ? countryOfRegion(regionId) : countryCode, regionId };
  }, [route, onStadium, stadium.data, match.data, club.data]);
  const geo = entityLoading ? heldGeo.current : freshGeo;

  const selectedCountry = useMemo(
    () => (geo.countryCode ? (countries.find((c) => c.iso2 === geo.countryCode) ?? null) : null),
    [countries, geo.countryCode],
  );

  useEffect(() => {
    const iso2 = selectedCountry?.iso2;
    if (!iso2 || !hasRegions(iso2)) return;
    let cancelled = false;
    import('../features/explore/regions')
      .then((m) => m.loadRegionSet(iso2))
      .then((set) => !cancelled && set && setRegionsOf({ iso2, set }))
      // sem o arquivo das regiões (não gerado ou rede fora), o país abre inteiro, sem divisões
      .catch((e: Error) => console.warn(`Regiões de ${iso2} indisponíveis: ${e.message}`));
    return () => {
      cancelled = true;
    };
  }, [selectedCountry?.iso2]);

  const regionsReady = !!selectedCountry && regionsOf?.iso2 === selectedCountry.iso2;
  const regions = regionsReady ? regionsOf!.set.regions : [];
  const regionLines = regionsReady ? regionsOf!.set : null;
  const selectedRegion = geo.regionId ? (regions.find((r) => r.id === geo.regionId) ?? null) : null;

  // Modo leve: país pelo Intl e estado pela lista da API (a mesma do painel de estados).
  const liteIso2 = display.lite ? geo.countryCode : null;
  const liteRegions = useApi(liteIso2 && hasRegions(liteIso2) ? `regions:${liteIso2}` : null, (s) =>
    api.regions(liteIso2!, s),
  );
  const placeCountry: { iso2: string; name: string } | null = useMemo(() => {
    if (selectedCountry?.iso2) return { iso2: selectedCountry.iso2, name: selectedCountry.name };
    if (!liteIso2) return null;
    const name = countryName(liteIso2);
    return name ? { iso2: liteIso2, name } : null;
  }, [selectedCountry, liteIso2]);
  const placeRegion: { id: string; name: string } | null = useMemo(() => {
    if (selectedRegion) return selectedRegion;
    if (!liteIso2 || !geo.regionId) return null;
    const r = liteRegions.data?.find((x) => x.id === geo.regionId);
    return r ? { id: r.id, name: r.name } : null;
  }, [selectedRegion, liteIso2, geo.regionId, liteRegions.data]);

  // Alfinetes: todos os estádios do país aberto.
  const countryIso2 = selectedCountry?.iso2 ?? null;
  const countryStadiums = useApi(countryIso2 ? `country-stadiums:${countryIso2}` : null, (s) =>
    api.countryStadiums(countryIso2!, s),
  );

  // Ponto em foco (estádio da página atual)
  const point = useMemo(() => {
    if (onStadium) return stadium.data?.location ?? null;
    if (route.page === 'match') return match.data?.location ?? null;
    if (route.page === 'club') return club.data?.stadiums[0]?.location ?? null;
    return null;
  }, [route.page, onStadium, stadium.data, match.data, club.data]);

  // Champions, Libertadores: o planeta destaca os países dos clubes da temporada
  const highlightCountries = useMemo(
    () =>
      route.page === 'competition' && competitionName?.id === route.id
        ? competitionName.countries
        : NO_COUNTRIES,
    [route, competitionName],
  );

  const selectedStadiumId =
    route.page === 'stadium' || route.page === 'stadium3d'
      ? route.id
      : route.page === 'match'
        ? (match.data?.stadium?.id ?? null)
        : route.page === 'club'
          ? (club.data?.stadiums[0]?.id ?? null)
          : null;

  const freshFocus: CameraTarget | null = useMemo(() => {
    if (point) {
      return {
        id: `point:${point.lat},${point.lng}`,
        centroid: [point.lng, point.lat],
        extent: POINT_EXTENT,
      };
    }
    // continental: a câmera vai para o meio dos países em destaque (Europa na Champions)
    if (route.page === 'competition' && highlightCountries.length)
      return groupFocus(countries.filter((c) => c.iso2 && highlightCountries.includes(c.iso2)));
    if (
      ['live', 'agenda', 'search', 'competition', 'competitions', 'player', 'minigames'].includes(
        route.page,
      )
    )
      return null;
    return selectedRegion ?? selectedCountry;
  }, [point, route.page, selectedRegion, selectedCountry, highlightCountries, countries]);
  const focus = entityLoading ? heldFocus.current : freshFocus;

  useEffect(() => {
    if (entityLoading) return;
    heldGeo.current = geo;
    heldFocus.current = focus;
  });

  // ---------- URLs inválidas voltam para o nível válido mais próximo ----------

  useEffect(() => {
    if (route.page === 'unknown') {
      setNotice('Essa página não existe. Voltamos para o planeta.');
      navigate('/', { replace: true });
      return;
    }
    // apelido curto: /jogos abre os minijogos
    if (route.page === 'minigames' && pathname.replace(/\/+$/, '') === '/jogos') {
      navigate('/minijogos', { replace: true });
      return;
    }
    if (route.page === 'minigames' && route.game && !GAMES.some((g) => g.slug === route.game)) {
      setNotice('Esse minijogo não existe. Veja os que temos.');
      navigate('/minijogos', { replace: true });
      return;
    }
    if (route.page === 'explore' && liteIso2) {
      // modo leve: sem o mapa, confere pelo nome do país e pela lista de estados
      if (!placeCountry) navigate('/', { replace: true });
      else if (
        geo.regionId &&
        (!hasRegions(liteIso2) || (liteRegions.status === 'success' && !placeRegion))
      )
        navigate(countryPath(liteIso2), { replace: true });
      return;
    }
    if (route.page !== 'explore' || !countries.length || !geo.countryCode) return;
    if (!selectedCountry) {
      navigate('/', { replace: true });
    } else if (
      geo.regionId &&
      (!hasRegions(geo.countryCode) || (regionsReady && !selectedRegion))
    ) {
      navigate(countryPath(geo.countryCode), { replace: true });
    }
  }, [
    route,
    countries,
    geo,
    selectedCountry,
    regionsReady,
    selectedRegion,
    liteIso2,
    placeCountry,
    placeRegion,
    liteRegions.status,
    navigate,
    pathname,
  ]);

  // ---------- navegação ----------

  const goUp = useCallback(() => {
    switch (route.page) {
      case 'match':
        if (match.data?.stadium) return navigate(stadiumPath(match.data.stadium.id));
        return navigate(-1);
      case 'stadium3d':
        return navigate(stadiumPath(route.id));
      case 'stadium':
      case 'club':
        if (geo.regionId) return navigate(regionPath(geo.regionId));
        // país sem estados no globo (fora do Brasil, por enquanto): volta ao país
        if (geo.countryCode) return navigate(countryPath(geo.countryCode));
        return navigate('/');
      case 'live':
        return navigate('/agenda');
      case 'agenda':
      case 'search':
      case 'competitions':
        return navigate('/');
      case 'competition':
        return navigate('/competitions');
      case 'minigames':
        return navigate(route.game ? '/minijogos' : '/');
      case 'player': {
        const c = player.data?.clubs[0];
        return navigate(c ? `/club/${c.id}` : '/');
      }
      case 'explore':
        if (route.level === 'region') return navigate(countryPath(route.countryCode));
        if (route.level === 'country') return navigate('/');
    }
  }, [route, match.data, player.data, geo.regionId, geo.countryCode, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const el = e.target as HTMLElement | null;
      // Esc dentro de campo de texto ou lista de opções é do campo, não da navegação
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable))
        return;
      goUp();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goUp]);

  const atCountryLevel = route.page === 'explore' && route.level === 'country';

  const onSelectCountry = useCallback(
    (c: Country) => {
      if (!c.iso2) return; // territórios sem código ISO ainda não têm página
      if (c.iso2 === selectedCountry?.iso2 && atCountryLevel) return;
      navigate(countryPath(c.iso2));
    },
    [selectedCountry, atCountryLevel, navigate],
  );

  const onSelectRegion = useCallback((r: Region) => navigate(regionPath(r.id)), [navigate]);
  const onSelectStadium = useCallback(
    (s: StadiumSummaryDTO) => navigate(stadiumPath(s.id)),
    [navigate],
  );
  const onSelectMatch = useCallback((m: MatchSummaryDTO) => navigate(matchPath(m.id)), [navigate]);

  // ---------- textos do HUD ----------

  const crumbs: Crumb[] = [];
  if (placeCountry) crumbs.push({ label: placeCountry.name, to: countryPath(placeCountry.iso2) });
  if (placeRegion) crumbs.push({ label: placeRegion.name, to: regionPath(placeRegion.id) });
  if (onStadium && stadium.data) crumbs.push({ label: stadium.data.name });
  if (route.page === 'match' && match.data) {
    if (match.data.stadium)
      crumbs.push({ label: match.data.stadium.name, to: stadiumPath(match.data.stadium.id) });
    crumbs.push({
      label: `${match.data.home.shortName ?? match.data.home.name} x ${match.data.away.shortName ?? match.data.away.name}`,
      to: matchPath(match.data.id),
    });
  }
  if (route.page === 'club' && club.data) crumbs.push({ label: club.data.name });
  if (route.page === 'player' && player.data) {
    const c = player.data.clubs[0];
    crumbs.splice(0, crumbs.length, ...(c ? [{ label: c.name, to: `/club/${c.id}` }] : []), {
      label: player.data.name,
    });
  }
  if (route.page === 'agenda') crumbs.splice(0, crumbs.length, { label: 'Jogos' });
  if (route.page === 'live')
    crumbs.splice(0, crumbs.length, { label: 'Jogos', to: '/agenda' }, { label: 'Ao vivo' });
  if (route.page === 'search') crumbs.splice(0, crumbs.length, { label: 'Busca' });
  if (route.page === 'competitions') crumbs.splice(0, crumbs.length, { label: 'Campeonatos' });
  if (route.page === 'minigames') {
    const g = GAMES.find((x) => x.slug === route.game);
    crumbs.splice(
      0,
      crumbs.length,
      ...(g
        ? [{ label: 'Minijogos', to: '/minijogos' }, { label: g.title }]
        : [{ label: 'Minijogos' }]),
    );
  }
  if (route.page === 'competition') {
    // o nome do campeonato (quando já carregou) dá o título da aba do navegador
    const name = competitionName?.id === route.id ? competitionName.name : null;
    crumbs.splice(
      0,
      crumbs.length,
      { label: 'Campeonatos', to: '/competitions' },
      { label: name ?? 'Tabela' },
    );
  }

  const exploring = route.page === 'explore';
  const selectedPlace = selectedRegion ?? selectedCountry;
  const hovered = hover.region ?? hover.country;
  const showingHover = !!hovered && hovered.id !== selectedPlace?.id;

  let title: string | null = null;
  let coords: [number, number] | null = null;
  let hint: string | null = null;
  if (showingHover) {
    title = hovered.name;
    coords = hovered.centroid;
    hint = 'Clique para aproximar';
  } else if (exploring && selectedPlace) {
    title = selectedPlace.name;
    coords = selectedPlace.centroid;
    if (selectedCountry && !selectedRegion && regions.length > 0)
      hint = `Escolha ${regionArticle(selectedCountry.iso2)} ${regionNoun(selectedCountry.iso2)} no mapa`;
  }

  const back =
    exploring && selectedPlace && !showingHover
      ? {
          label: selectedRegion ? `${selectedCountry?.name}` : 'Planeta',
          onClick: goUp,
        }
      : null;

  let panel: ReactNode = null;
  if (display.lite && route.page === 'explore' && route.level === 'planet') {
    panel = <LiteHome />;
  } else if (
    display.lite &&
    route.page === 'explore' &&
    route.level === 'country' &&
    placeCountry
  ) {
    panel = <LiteCountryPanel iso2={placeCountry.iso2} name={placeCountry.name} onClose={goUp} />;
  } else if (route.page === 'explore' && route.level === 'region' && placeRegion) {
    panel = <RegionPanel regionId={placeRegion.id} name={placeRegion.name} />;
  } else if (route.page === 'stadium' || (route.page === 'stadium3d' && display.lite)) {
    panel = <StadiumPanel id={route.id} state={stadium} onClose={goUp} />;
  } else if (route.page === 'match') {
    panel = <MatchPanel state={match} onClose={goUp} />;
  } else if (route.page === 'club') {
    panel = <ClubPanel state={club} onClose={goUp} />;
  } else if (route.page === 'player') {
    panel = <PlayerPanel state={player} onClose={goUp} />;
  } else if (route.page === 'live') {
    panel = <LivePanel onClose={goUp} />;
  } else if (route.page === 'agenda') {
    panel = <AgendaPanel onClose={goUp} />;
  } else if (route.page === 'search') {
    panel = <SearchPanel onClose={goUp} />;
  } else if (route.page === 'competitions') {
    panel = <CompetitionsPanel onClose={goUp} />;
  } else if (route.page === 'competition') {
    panel = <CompetitionPanel id={route.id} onClose={goUp} onName={onCompetitionName} />;
  } else if (route.page === 'minigames') {
    panel = <MinigamesPanel game={route.game} onClose={goUp} />;
  }

  useEffect(() => {
    const label = crumbs.at(-1)?.label ?? null;
    document.title = label ? `${label} — Planet Football` : 'Planet Football';
  });

  if (error) {
    return (
      <main className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-sm">
          <p className="text-[17px] font-semibold text-ink">Não foi possível carregar o mapa.</p>
          <p className="mt-1 text-muted">Verifique a conexão e recarregue a página. ({error})</p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-ink px-4 py-2 text-[14px] font-semibold text-card hover:bg-ink/90"
            >
              Recarregar
            </button>
            {!display.lite && (
              <button
                type="button"
                onClick={() => display.setLite(true)}
                className="rounded-lg border border-line bg-card px-4 py-2 text-[14px] text-ink hover:border-ink/30"
              >
                Ver sem o 3D
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-full">
      {panel && (
        <a
          href="#conteudo"
          className="sr-only z-[130] rounded-lg bg-ink px-3 py-2 text-[14px] font-semibold text-card focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Pular para o conteúdo
        </a>
      )}
      {!display.lite && (
        <Suspense fallback={<GlobeLoading />}>
          <GlobeScene
            quality={display.quality}
            paused={route.page === 'stadium3d'}
            spin={spin}
            reducedMotion={display.reducedMotion}
            dark={display.dark}
            panelOpen={!!panel}
            focus={focus}
            world={world}
            regions={regions}
            regionLines={regionLines}
            hoveredCountry={hover.country}
            hoveredRegion={hover.region}
            selectedCountry={selectedCountry}
            selectedRegion={selectedRegion}
            onHover={setHover}
            onSelectCountry={onSelectCountry}
            onSelectRegion={onSelectRegion}
            stadiums={countryStadiums.data ?? []}
            selectedStadiumId={selectedStadiumId}
            onSelectStadium={onSelectStadium}
            liveMatches={liveMatches.data ?? []}
            onSelectMatch={onSelectMatch}
            highlightCountries={highlightCountries}
          />
        </Suspense>
      )}
      {route.page === 'stadium3d' && !display.lite && (
        <Suspense fallback={<div className="fixed inset-0 z-[110] bg-paper" />}>
          <StadiumViewer stadium={stadium.data} onBack={goUp} />
        </Suspense>
      )}
      {notice && <Notice message={notice} onDone={clearNotice} />}
      <GoalCelebration />
      <ExploreOverlay
        crumbs={crumbs}
        title={title}
        coords={coords}
        hint={hint}
        back={back}
        showHelp={!display.lite && route.page === 'explore' && route.level === 'planet'}
        onLite={display.webgl && !display.lite ? () => display.setLite(true) : null}
        spin={display.lite ? null : { on: spin, toggle: () => setSpin((v) => !v) }}
        hasPanel={!!panel}
        announce={exploring && selectedPlace ? selectedPlace.name : null}
        idle={
          route.page === 'explore' && route.level === 'planet' ? (
            <HomeLegend favorites={<FavoritesShortcut />} />
          ) : null
        }
      >
        {panel}
      </ExploreOverlay>
      {route.page !== 'stadium3d' && <BottomNav />}
    </main>
  );
}

/** Enquanto o pacote do 3D baixa: o mesmo globo, desenhado só com CSS. */
function GlobeLoading() {
  return (
    <div className="absolute inset-0 flex items-center justify-center" role="status">
      <div className="pf-planet aspect-square w-[min(62vw,78vh)] animate-pulse" />
      <span className="sr-only">Carregando o planeta…</span>
    </div>
  );
}
