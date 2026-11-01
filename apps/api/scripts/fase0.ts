/**
 * Fase 0 — teste prático da API-Football.
 *
 * Uso: coloque API_FOOTBALL_KEY no arquivo apps/api/.env e rode
 *   npm run fase0 -w @pf/api
 *
 * Faz no máximo 8 chamadas e salva tudo em apps/api/replays/raw/.
 */
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://v3.football.api-sports.io';
const OUT = join(process.cwd(), 'replays', 'raw');
const KEY = process.env.API_FOOTBALL_KEY;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

let remaining = '?';

async function call(path: string, file: string): Promise<Json> {
  await new Promise((r) => setTimeout(r, 1500)); // respeita o limite por minuto
  const res = await fetch(BASE + path, { headers: { 'x-apisports-key': KEY! } });
  remaining = res.headers.get('x-ratelimit-requests-remaining') ?? remaining;
  const text = await res.text();
  writeFileSync(join(OUT, file), text, 'utf8');
  console.log(`  ✔ ${path}  →  replays/raw/${file}`);
  return JSON.parse(text);
}

function hasErrors(body: Json): string | null {
  const e = body?.errors;
  if (!e || (Array.isArray(e) && e.length === 0)) return null;
  return typeof e === 'object' ? Object.values(e).join(' | ') : String(e);
}

async function main() {
  if (!KEY) {
    console.error('\n✘ Falta a chave. Adicione API_FOOTBALL_KEY=... no arquivo apps/api/.env\n');
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  console.log('\nFase 0 — testando a API-Football\n');

  // 1. Plano
  const status = await call('/status', '01-status.json');
  const err1 = hasErrors(status);
  if (err1) throw new Error(`A API recusou a chave: ${err1}`);
  const plan = status.response?.subscription?.plan ?? 'desconhecido';

  // 2. Ligas do Brasil -> Série A
  const leagues = await call('/leagues?country=Brazil', '02-leagues-brazil.json');
  const serieA = leagues.response?.find(
    (l: Json) => l.league?.type === 'League' && /^serie a$/i.test(l.league?.name ?? ''),
  );
  if (!serieA) throw new Error('Série A não encontrada na lista de ligas do Brasil.');
  const leagueId = serieA.league.id;
  const seasons: Json[] = [...serieA.seasons].sort((a, b) => b.year - a.year);

  // 3. Descobre a temporada mais recente liberada no plano (até 4 tentativas)
  let season: number | null = null;
  let fixtures: Json[] = [];
  for (const s of seasons.slice(0, 4)) {
    const body = await call(
      `/fixtures?league=${leagueId}&season=${s.year}`,
      `03-fixtures-serie-a-${s.year}.json`,
    );
    const err = hasErrors(body);
    if (err) {
      console.log(`    temporada ${s.year} bloqueada: ${err}`);
      continue;
    }
    if (body.response?.length) {
      season = s.year;
      fixtures = body.response;
      break;
    }
  }
  if (!season) throw new Error('Nenhuma das temporadas recentes está liberada no seu plano.');

  // 4. Escolhe uma partida encerrada do São Paulo com mais gols
  const finished = fixtures.filter((f) => f.fixture?.status?.short === 'FT');
  const goals = (f: Json) => (f.goals?.home ?? 0) + (f.goals?.away ?? 0);
  const isSaoPaulo = (f: Json) =>
    [f.teams?.home?.name, f.teams?.away?.name].some((n: string) => /s[aã]o paulo/i.test(n ?? ''));
  const pool = finished.filter(isSaoPaulo).length ? finished.filter(isSaoPaulo) : finished;
  const match = [...pool].sort((a, b) => goals(b) - goals(a))[0];
  if (!match) throw new Error('Nenhuma partida encerrada encontrada.');

  // 5. Partida completa
  const detail = await call(`/fixtures?id=${match.fixture.id}`, '04-fixture-completa.json');
  const full = detail.response?.[0];

  // 6. Estádio
  const venueId = full?.fixture?.venue?.id;
  const venue = venueId ? await call(`/venues?id=${venueId}`, '05-venue.json') : null;
  const v = venue?.response?.[0];

  // Resumo
  const events: Json[] = full?.events ?? [];
  const eventKeys = events[0] ? Object.keys(events[0]).join(', ') : '(sem eventos)';
  const venueKeys = v ? Object.keys(v) : [];
  const hasCoords = venueKeys.some((k) => /lat|lon|coord/i.test(k));

  console.log(`
──────────── RESUMO DA FASE 0 ────────────
Plano:                 ${plan}
Série A (ID):          ${leagueId}
Temporada liberada:    ${season}
Partida escolhida:     ${match.teams.home.name} ${match.goals.home} x ${match.goals.away} ${match.teams.away.name} (ID ${match.fixture.id})
Eventos na partida:    ${events.length}
Campos de um evento:   ${eventKeys}
Evento tem ID próprio: ${events[0] && 'id' in events[0] ? 'SIM' : 'NÃO'}
Escalações:            ${full?.lineups?.length ?? 0} times
Estatísticas:          ${full?.statistics?.length ?? 0} times
Estádio:               ${v?.name ?? '(sem estádio)'} — ${v?.city ?? ''}
Estádio tem coordenada: ${v ? (hasCoords ? 'SIM' : 'NÃO') : '-'}
Chamadas restantes hoje: ${remaining}
──────────────────────────────────────────
Copie este resumo e mande no chat.
`);
}

main().catch((e) => {
  console.error(`\n✘ ${e instanceof Error ? e.message : e}\n`);
  process.exit(1);
});
